import gzip
import json
import tarfile
import unittest
from io import BytesIO
from pathlib import Path
from unittest.mock import patch

import inventory
from inventory import build_field_mapping, build_report, count_value_tuples, reference_target, views_inventory


SQL = """CREATE TABLE `node` (
  `nid` int(10) unsigned NOT NULL,
  `type` varchar(32) NOT NULL,
  PRIMARY KEY (`nid`)
) ENGINE=InnoDB;
CREATE TABLE `field_data_field_title` (
  `entity_id` int(10) NOT NULL,
  `field_title_value` varchar(255) DEFAULT NULL
) ENGINE=InnoDB;
CREATE TABLE `cache_bootstrap` (`cid` varchar(255)) ENGINE=InnoDB;
INSERT INTO `node` (`nid`, `type`) VALUES
(1,'article'),
(2,'page');
INSERT INTO `field_data_field_title` VALUES (1,'A title with (parentheses; and semicolon)');
CREATE TABLE `views_view` (
  `vid` int(10) unsigned NOT NULL,
  `name` varchar(128) NOT NULL,
  `description` varchar(255) NOT NULL,
  `tag` varchar(80) NOT NULL,
  `base_table` varchar(128) NOT NULL,
  `human_name` varchar(255) NOT NULL,
  `core` int(10) NOT NULL
) ENGINE=InnoDB;
CREATE TABLE `views_display` (
  `vid` int(10) unsigned NOT NULL,
  `id` varchar(64) NOT NULL,
  `display_plugin` varchar(64) NOT NULL,
  `position` int(10) NOT NULL,
  `display_title` varchar(255) NOT NULL,
  `display_options` longtext NOT NULL
) ENGINE=InnoDB;
INSERT INTO `views_view` VALUES (1,'news','Private description','default','node','News','7');
INSERT INTO `views_display` VALUES (1,'page_1','page',0,'News page','a:2:{s:4:"path";s:10:"news";s:7:"access";a:0:{}}');
CREATE TABLE `file_managed` (
  `fid` int(10) unsigned NOT NULL,
  `uid` int(10) unsigned NOT NULL,
  `filename` varchar(255) NOT NULL,
  `uri` varchar(255) NOT NULL,
  `filemime` varchar(255) NOT NULL,
  `filesize` int(10) unsigned NOT NULL,
  `status` tinyint(4) NOT NULL,
  `timestamp` int(11) NOT NULL
) ENGINE=InnoDB;
INSERT INTO `file_managed` VALUES
(10,1,'photo.jpg','public://images/photo.jpg','image/jpeg',5,1,1),
(11,1,'missing.jpg','public://images/missing.jpg','image/jpeg',7,1,1);
CREATE TABLE `field_data_field_image` (
  `entity_type` varchar(255) NOT NULL,
  `entity_id` int(10) NOT NULL,
  `field_image_fid` int(10) NOT NULL,
  `delta` int(10) NOT NULL
) ENGINE=InnoDB;
INSERT INTO `field_data_field_image` VALUES ('node',1,10,0),('node',2,11,0),('node',3,99,0);
"""

SQL_10_COLUMN_FILE_MANAGED = SQL.replace(
    "  `timestamp` int(11) NOT NULL",
    "  `timestamp` int(11) NOT NULL,\n"
    "  `uuid` varchar(36) NOT NULL,\n"
    "  `created_by_test` int(11) NOT NULL",
).replace(
    "(10,1,'photo.jpg','public://images/photo.jpg','image/jpeg',5,1,1),\n"
    "(11,1,'missing.jpg','public://images/missing.jpg','image/jpeg',7,1,1);",
    "(10,1,'photo.jpg','public://images/photo.jpg','image/jpeg',5,1,1,'synthetic-a',10),\n"
    "(11,1,'missing.jpg','public://images/missing.jpg','image/jpeg',7,1,1,'synthetic-b',11);",
)


def create_exports(tmp_path: Path, sql_text: str = SQL) -> tuple[Path, Path]:
    sql_path = tmp_path / "mysql.sql.gz"
    with gzip.open(sql_path, "wt", encoding="utf-8") as output:
        output.write(sql_text)

    archive_path = tmp_path / "goldgetters-files.tar.gz"
    with tarfile.open(archive_path, "w:gz") as archive:
        source = b"image"
        info = tarfile.TarInfo("files/images/photo.jpg")
        info.size = len(source)
        archive.addfile(info, BytesIO(source))
        generated = b"derivative"
        info = tarfile.TarInfo("files/styles/thumbnail/photo.jpg")
        info.size = len(generated)
        archive.addfile(info, BytesIO(generated))
    return sql_path, archive_path


def build_multi_pass_reference_report(sql_path: Path, archive_path: Path) -> dict:
    """Build the safe report through the former per-table scan strategy."""
    with gzip.open(sql_path, "rt", encoding="utf-8", errors="replace") as source:
        dump = source.read()

    tables = {}
    for statement in inventory.sql_statements(dump):
        schema = inventory.CREATE_TABLE_RE.search(statement)
        if schema and inventory.is_relevant(schema.group("name")):
            name = schema.group("name")
            tables[name] = {
                "columns": inventory.parse_columns(schema.group("body")),
                "row_count": 0,
            }
    for statement in inventory.sql_statements(dump):
        insert = inventory.INSERT_RE.search(statement)
        if insert and insert.group("name") in tables:
            tables[insert.group("name")]["row_count"] += count_value_tuples(
                insert.group("values")
            )

    def project(table: str, output_columns: list[str], *, strict: bool = False) -> list[dict]:
        columns = [column["name"] for column in tables[table]["columns"]]
        return inventory.selected_rows(
            dump, table, columns, output_columns, strict=strict
        )

    field_definitions = project(
        "field_config",
        [
            "id",
            "field_name",
            "type",
            "module",
            "active",
            "cardinality",
            "translatable",
            "deleted",
        ],
    ) if "field_config" in tables else []
    field_instances = project(
        "field_config_instance", inventory.FIELD_CONFIG_INSTANCE_SAFE_COLUMNS, strict=True
    ) if "field_config_instance" in tables else []
    node_types = project(
        "node_type", ["type", "name", "base", "module", "has_title", "custom", "disabled"]
    ) if "node_type" in tables else []
    field_storage = sorted(
        name.removeprefix("field_data_")
        for name in tables
        if name.startswith("field_data_")
    )
    content_types = sorted(
        name.removeprefix("field_data_").split("_", 1)[0]
        for name in tables
        if name.startswith("field_data_")
    )
    sql = {
        "sha256": inventory.sha256(sql_path),
        "size_bytes": sql_path.stat().st_size,
        "tables": dict(sorted(tables.items())),
        "field_storage_tables": field_storage,
        "field_storage_prefixes": sorted(set(content_types)),
        "field_definitions": field_definitions,
        "field_instances": field_instances,
        "field_mapping": build_field_mapping(field_definitions, field_instances),
        "reference_candidates": inventory.reference_candidates(tables),
        "node_types": node_types,
        "views": views_inventory(dump),
    }
    return {
        "schema_version": 1,
        "sql_export": {"path": sql_path.name, **sql},
        "files_export": {
            "path": archive_path.name,
            **inventory.archive_inventory(archive_path),
            **inventory.media_inventory(dump, archive_path, tables),
        },
    }


FIELD_CONFIG_INSTANCE_SQL = """
CREATE TABLE `field_config` (
  `id` int(10) NOT NULL,
  `field_name` varchar(64) NOT NULL,
  `type` varchar(32) NOT NULL,
  `module` varchar(32) NOT NULL,
  `active` int(1) NOT NULL,
  `cardinality` int(10) NOT NULL,
  `translatable` int(1) NOT NULL,
  `deleted` int(1) NOT NULL,
  `data` longtext NOT NULL
) ENGINE=InnoDB;
INSERT INTO `field_config` VALUES
(101,'field_image','image','image',1,1,0,0,'FIELD_DEFINITION_CONFIG_SECRET');
CREATE TABLE `field_config_instance` (
  `id` int(10) NOT NULL,
  `field_id` int(10) NOT NULL,
  `field_name` varchar(64) NOT NULL,
  `entity_type` varchar(32) NOT NULL,
  `bundle` varchar(32) NOT NULL,
  `data` longtext NOT NULL,
  `deleted` int(1) NOT NULL,
  `custom_private_option` longtext NOT NULL
) ENGINE=InnoDB;
INSERT INTO `field_config_instance` VALUES
(201,101,'field_image','node','article','SERIALIZED_INSTANCE_CONFIG_SECRET',0,'CUSTOM_COLUMN_SECRET');
"""


class InventoryTests(unittest.TestCase):
    def test_count_value_tuples_ignores_parentheses_inside_strings(self):
        self.assertEqual(count_value_tuples("(1,'x(y)'),(2,'z')"), 2)

    def test_inventory_handles_leading_sql_comment_forms_and_preserves_counts(self):
        commented = SQL.replace(
            "INSERT INTO `node` (`nid`, `type`) VALUES",
            "/* leading block; comment */\n"
            "INSERT INTO `node` (`nid`, `type`) VALUES",
        ).replace(
            "INSERT INTO `file_managed` VALUES",
            "-- leading line; comment\nINSERT INTO `file_managed` VALUES",
        ).replace(
            "INSERT INTO `field_data_field_image` VALUES",
            "# leading hash; comment\nINSERT INTO `field_data_field_image` VALUES",
        )

        from tempfile import TemporaryDirectory

        with TemporaryDirectory() as directory:
            sql_path, archive_path = create_exports(Path(directory), commented)
            report = build_report(sql_path, archive_path)

        tables = report["sql_export"]["tables"]
        self.assertEqual(tables["node"]["row_count"], 2)
        self.assertEqual(tables["file_managed"]["row_count"], 2)
        self.assertEqual(tables["field_data_field_image"]["row_count"], 3)
        self.assertEqual(
            [row["fid"] for row in report["files_export"]["managed_files"]],
            [10, 11],
        )
        self.assertEqual(
            report["files_export"]["managed_files"][0]["references"][0]["entity_id"],
            1,
        )

    def test_inventory_fails_closed_on_malformed_or_data_bearing_comments(self):
        malformed = SQL + "\n/* unfinished comment"
        executable = SQL.replace(
            "INSERT INTO `file_managed` VALUES",
            "/*!50000 INSERT INTO `file_managed` VALUES",
        ).replace(
            "(11,1,'missing.jpg','public://images/missing.jpg','image/jpeg',7,1,1);",
            "(11,1,'missing.jpg','public://images/missing.jpg','image/jpeg',7,1,1) */;",
        )

        from tempfile import TemporaryDirectory

        for label, sql_text in (("unterminated block", malformed), ("executable data", executable)):
            with self.subTest(comment=label), TemporaryDirectory() as directory:
                sql_path, archive_path = create_exports(Path(directory), sql_text)
                with self.assertRaises(ValueError):
                    build_report(sql_path, archive_path)

    def test_build_report_contains_schema_counts_and_archive_metadata(self):
        with self.subTest("temporary exports"):
            from tempfile import TemporaryDirectory

            with TemporaryDirectory() as directory:
                sql_path, archive_path = create_exports(Path(directory))
                report = build_report(sql_path, archive_path)

        self.assertEqual(report["schema_version"], 1)
        self.assertEqual(report["sql_export"]["tables"]["node"]["row_count"], 2)
        self.assertEqual(
            report["sql_export"]["tables"]["field_data_field_title"]["row_count"],
            1,
        )
        self.assertNotIn("cache_bootstrap", report["sql_export"]["tables"])
        self.assertEqual(report["files_export"]["file_count"], 2)
        self.assertEqual(report["files_export"]["categories"]["generated_or_cache"], 1)
        self.assertEqual(report["files_export"]["extensions"][".jpg"], 2)

    def test_field_mapping_joins_definitions_to_bundles(self):
        mapping = build_field_mapping(
            [
                {
                    "id": 1,
                    "field_name": "field_logo",
                    "type": "image",
                    "module": "image",
                    "cardinality": 1,
                    "translatable": 0,
                    "deleted": 0,
                }
            ],
            [
                {
                    "field_id": 1,
                    "field_name": "field_logo",
                    "entity_type": "node",
                    "bundle": "team",
                    "deleted": 0,
                }
            ],
        )
        self.assertEqual(mapping[0]["bundle"], "team")
        self.assertEqual(mapping[0]["type"], "image")

    def test_reference_target_identifies_drupal_foreign_key_conventions(self):
        self.assertEqual(reference_target("field_data_field_logo", "field_logo_fid")[0], "file_managed.fid")
        self.assertEqual(reference_target("field_data_field_title", "entity_id")[0], "node.nid")

    def test_views_inventory_keeps_metadata_but_not_serialized_values(self):
        views = views_inventory(SQL)
        self.assertEqual(views["view_count"], 1)
        self.assertEqual(views["display_count"], 1)
        self.assertEqual(views["displays"][0]["display_plugin"], "page")
        self.assertIn("path", views["displays"][0]["display_options_keys"])
        self.assertNotIn("news", json.dumps(views["displays"][0]["display_options_keys"]))

    def test_report_is_json_serializable(self):
        from tempfile import TemporaryDirectory

        with TemporaryDirectory() as directory:
            sql_path, archive_path = create_exports(Path(directory))
            json.dumps(build_report(sql_path, archive_path))

    def test_inventory_build_scans_dump_once_and_preserves_projection(self):
        # Repeated inserts make this a small stand-in for a large Drupal dump.
        extra_nodes = "\n".join(
            f"INSERT INTO `node` (`nid`, `type`) VALUES ({nid},'article');"
            for nid in range(3, 53)
        )
        sql_text = SQL + "\n" + extra_nodes

        from tempfile import TemporaryDirectory

        with TemporaryDirectory() as directory:
            sql_path, archive_path = create_exports(Path(directory), sql_text)
            with patch("inventory.sql_statements", wraps=inventory.sql_statements) as scan:
                report = build_report(sql_path, archive_path)
            reference = build_multi_pass_reference_report(sql_path, archive_path)

        # The former implementation rescanned the full dump for every selected
        # table and file-reference table. The indexed build has one scanner pass.
        self.assertEqual(scan.call_count, 1)
        self.assertEqual(report, reference)
        self.assertEqual(report["sql_export"]["tables"]["node"]["row_count"], 52)
        self.assertEqual(report["sql_export"]["views"]["view_count"], 1)
        self.assertEqual(report["sql_export"]["views"]["display_count"], 1)
        self.assertEqual(
            [row["fid"] for row in report["files_export"]["managed_files"]],
            [10, 11],
        )
        self.assertEqual(
            report["files_export"]["managed_files"][0]["references"][0]["entity_id"],
            1,
        )

    def test_field_config_instance_uses_a_private_safe_field_allowlist(self):
        from tempfile import TemporaryDirectory

        with TemporaryDirectory() as directory:
            sql_path, archive_path = create_exports(
                Path(directory), SQL + FIELD_CONFIG_INSTANCE_SQL
            )
            report = build_report(sql_path, archive_path)
            reference = build_multi_pass_reference_report(sql_path, archive_path)

        self.assertEqual(report, reference)
        report_text = json.dumps(report)
        self.assertNotIn("FIELD_DEFINITION_CONFIG_SECRET", report_text)
        self.assertNotIn("SERIALIZED_INSTANCE_CONFIG_SECRET", report_text)
        self.assertNotIn("CUSTOM_COLUMN_SECRET", report_text)
        self.assertEqual(
            set(report["sql_export"]["field_instances"][0]),
            {"field_id", "field_name", "entity_type", "bundle", "deleted"},
        )
        self.assertEqual(
            report["sql_export"]["field_mapping"],
            [
                {
                    "bundle": "article",
                    "entity_type": "node",
                    "field_name": "field_image",
                    "type": "image",
                    "module": "image",
                    "cardinality": 1,
                    "translatable": 0,
                    "deleted": 0,
                }
            ],
        )

    def test_inventory_indexes_empty_reference_tables(self):
        sql_text = SQL + """
CREATE TABLE `field_data_field_unused_image` (
  `entity_id` int(10) NOT NULL,
  `field_unused_image_fid` int(10) NOT NULL
) ENGINE=InnoDB;
"""
        from tempfile import TemporaryDirectory

        with TemporaryDirectory() as directory:
            sql_path, archive_path = create_exports(Path(directory), sql_text)
            report = build_report(sql_path, archive_path)

        self.assertEqual(
            report["sql_export"]["tables"]["field_data_field_unused_image"]["row_count"],
            0,
        )
        self.assertEqual(report["files_export"]["dangling_file_references"][0]["fid"], 99)

    def test_media_inventory_maps_managed_files_and_reports_missing_references(self):
        from tempfile import TemporaryDirectory

        with TemporaryDirectory() as directory:
            sql_path, archive_path = create_exports(Path(directory))
            report = build_report(sql_path, archive_path)

        files = report["files_export"]["managed_files"]
        self.assertEqual(files[0]["fid"], 10)
        self.assertEqual(files[0]["archive_path"], "files/images/photo.jpg")
        self.assertTrue(files[0]["archive_present"])
        self.assertEqual(files[0]["references"][0]["entity_id"], 1)
        self.assertEqual(report["files_export"]["missing_archive_files"], [11])
        self.assertEqual(
            report["files_export"]["dangling_file_references"],
            [{"fid": 99, "table": "field_data_field_image", "column": "field_image_fid", "entity_id": 3}],
        )

    def test_media_inventory_reads_all_columns_from_ten_column_schema(self):
        from tempfile import TemporaryDirectory

        with TemporaryDirectory() as directory:
            sql_path, archive_path = create_exports(
                Path(directory), SQL_10_COLUMN_FILE_MANAGED
            )
            report = build_report(sql_path, archive_path)

        files = report["files_export"]["managed_files"]
        self.assertEqual([row["fid"] for row in files], [10, 11])
        self.assertEqual(files[0]["references"][0]["entity_id"], 1)
        self.assertEqual(report["files_export"]["missing_archive_files"], [11])
        self.assertEqual(
            report["files_export"]["dangling_file_references"][0]["fid"], 99
        )

    def test_media_inventory_maps_reordered_insert_columns_by_name(self):
        reordered_managed = SQL.replace(
            "INSERT INTO `file_managed` VALUES",
            "INSERT INTO `file_managed` "
            "(`timestamp`, `status`, `filesize`, `filemime`, `uri`, `filename`, `uid`, `fid`) VALUES",
        ).replace(
            "(10,1,'photo.jpg','public://images/photo.jpg','image/jpeg',5,1,1),\n"
            "(11,1,'missing.jpg','public://images/missing.jpg','image/jpeg',7,1,1);",
            "(1,1,5,'image/jpeg','public://images/photo.jpg','photo.jpg',1,10),\n"
            "(1,1,7,'image/jpeg','public://images/missing.jpg','missing.jpg',1,11);",
        )
        reordered_references = reordered_managed.replace(
            "INSERT INTO `field_data_field_image` VALUES",
            "INSERT INTO `field_data_field_image` "
            "(`field_image_fid`, `entity_id`, `delta`, `entity_type`) VALUES",
        ).replace(
            "('node',1,10,0),('node',2,11,0),('node',3,99,0);",
            "(10,1,0,'node'),(11,2,0,'node'),(99,3,0,'node');",
        )

        from tempfile import TemporaryDirectory

        with TemporaryDirectory() as directory:
            sql_path, archive_path = create_exports(
                Path(directory), reordered_references
            )
            report = build_report(sql_path, archive_path)

        managed = report["files_export"]["managed_files"]
        self.assertEqual([row["fid"] for row in managed], [10, 11])
        self.assertEqual(managed[0]["filename"], "photo.jpg")
        self.assertEqual(managed[0]["uri"], "public://images/photo.jpg")
        self.assertEqual(managed[0]["references"][0]["entity_id"], 1)
        self.assertEqual(
            report["files_export"]["dangling_file_references"][0]["fid"], 99
        )

    def test_media_inventory_rejects_invalid_insert_column_lists(self):
        cases = (
            (
                "unknown managed column",
                SQL.replace(
                    "INSERT INTO `file_managed` VALUES",
                    "INSERT INTO `file_managed` "
                    "(`fid`, `uid`, `filename`, `uri`, `filemime`, `filesize`, `status`, `unknown`) VALUES",
                ),
            ),
            (
                "duplicate managed column",
                SQL.replace(
                    "INSERT INTO `file_managed` VALUES",
                    "INSERT INTO `file_managed` "
                    "(`fid`, `uid`, `filename`, `uri`, `filemime`, `filesize`, `status`, `status`) VALUES",
                ),
            ),
            (
                "incomplete managed column list",
                SQL.replace(
                    "INSERT INTO `file_managed` VALUES",
                    "INSERT INTO `file_managed` (`fid`, `filename`) VALUES",
                ),
            ),
            (
                "unknown reference column",
                SQL.replace(
                    "INSERT INTO `field_data_field_image` VALUES",
                    "INSERT INTO `field_data_field_image` "
                    "(`entity_type`, `entity_id`, `field_image_fid`, `unknown`) VALUES",
                ),
            ),
            (
                "duplicate reference column",
                SQL.replace(
                    "INSERT INTO `field_data_field_image` VALUES",
                    "INSERT INTO `field_data_field_image` "
                    "(`entity_type`, `entity_id`, `field_image_fid`, `field_image_fid`) VALUES",
                ),
            ),
            (
                "incomplete reference column list",
                SQL.replace(
                    "INSERT INTO `field_data_field_image` VALUES",
                    "INSERT INTO `field_data_field_image` (`entity_id`, `field_image_fid`) VALUES",
                ),
            ),
        )

        from tempfile import TemporaryDirectory

        for label, sql_text in cases:
            with self.subTest(layout=label), TemporaryDirectory() as directory:
                sql_path, archive_path = create_exports(Path(directory), sql_text)
                with self.assertRaises(ValueError):
                    build_report(sql_path, archive_path)

    def test_media_inventory_fails_closed_on_unknown_or_ambiguous_schema(self):
        from tempfile import TemporaryDirectory

        unknown = SQL.replace("  `uri` varchar(255) NOT NULL,\n", "")
        ambiguous_column = SQL.replace(
            "  `timestamp` int(11) NOT NULL\n) ENGINE=InnoDB;",
            "  `timestamp` int(11) NOT NULL,\n"
            "  `fid` int(10) unsigned NOT NULL\n) ENGINE=InnoDB;",
        )
        wrong_row_width = SQL_10_COLUMN_FILE_MANAGED.replace(
            "(10,1,'photo.jpg','public://images/photo.jpg','image/jpeg',5,1,1,'synthetic-a',10),\n"
            "(11,1,'missing.jpg','public://images/missing.jpg','image/jpeg',7,1,1,'synthetic-b',11);",
            "(10,1,'photo.jpg','public://images/photo.jpg','image/jpeg',5,1,1),\n"
            "(11,1,'missing.jpg','public://images/missing.jpg','image/jpeg',7,1,1);",
        )
        duplicate_table = SQL + "\nCREATE TABLE `file_managed` (`fid` int(10));\n"

        for label, sql_text in (
            ("missing required column", unknown),
            ("duplicate column", ambiguous_column),
            ("row width mismatch", wrong_row_width),
            ("duplicate table definition", duplicate_table),
        ):
            with self.subTest(layout=label), TemporaryDirectory() as directory:
                sql_path, archive_path = create_exports(Path(directory), sql_text)
                with self.assertRaises(ValueError):
                    build_report(sql_path, archive_path)


if __name__ == "__main__":
    unittest.main()
