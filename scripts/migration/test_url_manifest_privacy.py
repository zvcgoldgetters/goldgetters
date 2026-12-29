import gzip
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from url_manifest import build_manifest, crawl_query_parameters, normalize_path


class UrlManifestPrivacyTests(unittest.TestCase):
    def build_crawl_manifest(self, record):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        root = Path(directory.name)
        sql_path = root / "dump.sql.gz"
        with gzip.open(sql_path, "wt", encoding="utf-8") as output:
            output.write("INSERT INTO `node` (`nid`) VALUES (1);\n")
        crawl_path = root / "crawl.json"
        crawl_path.write_text(json.dumps({"urls": [record]}), encoding="utf-8")
        return build_manifest(sql_path, crawl_path)

    def test_crawl_query_values_and_url_components_are_not_saved(self):
        query_value = "fixture-value-456"
        manifest = self.build_crawl_manifest(
            {
                "url": f"https://legacy.example/drupal?q=newsarchief&token={query_value}#private-fragment",
                "query_parameters": ["page"],
                "status": 308,
            }
        )

        entry = next(item for item in manifest["entries"] if item["source"] == "crawl")
        serialized = json.dumps(manifest)

        self.assertEqual(entry["legacy_path"], "/drupal")
        self.assertEqual(entry["query_parameters"], ["page", "q", "token"])
        self.assertEqual(entry["expected_status"], 308)
        self.assertNotIn(query_value, serialized)
        self.assertNotIn("newsarchief", serialized)
        self.assertNotIn("legacy.example", serialized)
        self.assertNotIn("private-fragment", serialized)

    def test_query_only_urls_are_recorded_as_root_path_and_names_only(self):
        manifest = self.build_crawl_manifest({"path": "?q=private-value", "status": 404})

        entry = next(item for item in manifest["entries"] if item["source"] == "crawl")

        self.assertEqual(entry["legacy_path"], "/")
        self.assertEqual(entry["query_parameters"], ["q"])
        self.assertNotIn("private-value", json.dumps(manifest))

    def test_non_http_statuses_are_rejected_instead_of_written_as_expected_status(self):
        for status in (0, 99, 600, True, "200"):
            with self.subTest(status=status):
                with self.assertRaisesRegex(ValueError, "status must be an HTTP status code from 100 to 599"):
                    self.build_crawl_manifest({"path": "/news", "status": status})

    def test_sql_redirect_status_zero_uses_default(self):
        dump = """INSERT INTO `redirect`
        (`rid`, `hash`, `type`, `uid`, `source`, `source_options`, `redirect`,
         `redirect_options`, `language`, `status_code`, `last_used`, `count`)
        VALUES (4, 'synthetic-hash', 'redirect', 73, 'old/news',
        'a:0:{}', 'node/9', 'a:0:{}', 'en', 0, 123456, 2);
        """
        with TemporaryDirectory() as directory:
            sql_path = Path(directory) / "dump.sql.gz"
            with gzip.open(sql_path, "wt", encoding="utf-8") as output:
                output.write(dump)

            manifest = build_manifest(sql_path)

        redirect = next(item for item in manifest["entries"] if item["source"] == "redirect")
        self.assertEqual(redirect["expected_status"], 301)

    def test_query_parameter_names_must_be_strings(self):
        with self.assertRaisesRegex(ValueError, "query_parameters must be a list of strings"):
            self.build_crawl_manifest({"path": "/news", "query_parameters": ["page", 7]})

    def test_explicit_query_values_are_reduced_to_names_and_empty_names_are_dropped(self):
        names = crawl_query_parameters(
            "/news",
            ["page", "?bar=private-value", "token=fixture-value-456", "", "?"],
        )

        self.assertEqual(names, ["bar", "page", "token"])
        self.assertNotIn("private-value", json.dumps(names))
        self.assertNotIn("fixture-value-456", json.dumps(names))

    def test_path_matrix_parameters_are_removed(self):
        self.assertEqual(normalize_path("/news;session=fixture-value-456/item"), "/news/item")
        self.assertEqual(normalize_path("/news%3Bsession%3Dfixture-value-456/item"), "/news/item")
        manifest = self.build_crawl_manifest({"path": "/news;session=fixture-value-456/item"})
        self.assertEqual(
            next(item for item in manifest["entries"] if item["source"] == "crawl")["legacy_path"],
            "/news/item",
        )
        self.assertNotIn("fixture-value-456", json.dumps(manifest))

    def test_null_crawl_path_falls_back_to_url(self):
        manifest = self.build_crawl_manifest({"path": None, "url": "/news", "status": 200})
        self.assertTrue(any(item["source"] == "crawl" and item["legacy_path"] == "/news" for item in manifest["entries"]))

    def test_external_sql_menu_paths_are_skipped_without_colliding_with_local_paths(self):
        self.assertIsNone(normalize_path("mailto:person@external.example"))
        self.assertIsNone(normalize_path("javascript:alert(1)"))
        dump = """INSERT INTO `menu_links`
        (`mlid`, `menu_name`, `plid`, `link_path`, `router_path`, `link_title`, `options`, `module`,
         `hidden`, `external`, `has_children`, `expanded`, `weight`, `depth`, `customized`,
         `p1`, `p2`, `p3`, `p4`, `p5`, `p6`, `p7`, `p8`, `p9`, `updated`)
        VALUES (1, 'main-menu', 0, 'https://external.example/contact?key=fixture-value-456', '', 'External',
         'a:0:{}', 'menu', 0, 1, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0),
         (2, 'main-menu', 0, '/contact', '', 'Local', 'a:0:{}', 'menu', 0, 0, 0, 0, 0, 1, 1,
         2, 0, 0, 0, 0, 0, 0, 0, 0, 0),
         (3, 'main-menu', 0, 'mailto:person@external.example', '', 'Email', 'a:0:{}', 'menu', 0, 1,
         0, 0, 0, 1, 1, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0);
        """
        with TemporaryDirectory() as directory:
            sql_path = Path(directory) / "dump.sql.gz"
            with gzip.open(sql_path, "wt", encoding="utf-8") as output:
                output.write(dump)
            manifest = build_manifest(sql_path)

        menu_entries = [item for item in manifest["entries"] if item["source"] == "menu"]
        self.assertEqual([item["legacy_path"] for item in menu_entries], ["/contact"])
        serialized = json.dumps(manifest)
        self.assertNotIn("external.example", serialized)
        self.assertNotIn("person@external.example", serialized)
        self.assertNotIn("fixture-value-456", serialized)

    def test_sql_redirect_zero_maps_to_default_301_and_target_is_sanitized(self):
        value = "fixture-value-456"
        dump = f"""INSERT INTO `redirect`
        (`rid`, `hash`, `type`, `uid`, `source`, `source_options`, `redirect`,
         `redirect_options`, `language`, `status_code`, `last_used`, `count`)
        VALUES (4, 'synthetic-hash', 'redirect', 73, 'old/news',
        'a:0:{{}}', 'node/9?token={value}#private-fragment', 'a:0:{{}}', 'en', 0, 123456, 2);
        """
        with TemporaryDirectory() as directory:
            sql_path = Path(directory) / "dump.sql.gz"
            with gzip.open(sql_path, "wt", encoding="utf-8") as output:
                output.write(dump)
            manifest = build_manifest(sql_path)

        redirect = next(item for item in manifest["entries"] if item["source"] == "redirect")
        self.assertEqual(redirect["expected_status"], 301)
        self.assertEqual(redirect["target_drupal_id"], "node/9")
        self.assertNotIn(value, json.dumps(manifest))
        self.assertNotIn("private-fragment", json.dumps(manifest))

    def test_redirect_external_target_is_not_written(self):
        dump = """INSERT INTO `redirect`
        (`rid`, `hash`, `type`, `uid`, `source`, `source_options`, `redirect`,
         `redirect_options`, `language`, `status_code`, `last_used`, `count`)
        VALUES (4, 'synthetic-hash', 'redirect', 73, 'old/news',
        'a:0:{}', 'https://external.example/private?key=fixture-value-456', 'a:0:{}', 'en', 301, 123456, 2);
        """
        with TemporaryDirectory() as directory:
            sql_path = Path(directory) / "dump.sql.gz"
            with gzip.open(sql_path, "wt", encoding="utf-8") as output:
                output.write(dump)
            manifest = build_manifest(sql_path)

        redirect = next(item for item in manifest["entries"] if item["source"] == "redirect")
        self.assertIsNone(redirect["target_drupal_id"])
        self.assertNotIn("external.example", json.dumps(manifest))
        self.assertNotIn("fixture-value-456", json.dumps(manifest))

    def test_malformed_sql_redirect_status_is_rejected(self):
        for status in ("invalid", None, True, 99, 600):
            with self.subTest(status=status):
                dump = f"""INSERT INTO `redirect`
                (`rid`, `hash`, `type`, `uid`, `source`, `source_options`, `redirect`,
                 `redirect_options`, `language`, `status_code`, `last_used`, `count`)
                VALUES (4, 'synthetic-hash', 'redirect', 73, 'old/news',
                'a:0:{{}}', 'node/9', 'a:0:{{}}', 'en', {json.dumps(status)}, 123456, 2);
                """
                with TemporaryDirectory() as directory:
                    sql_path = Path(directory) / "dump.sql.gz"
                    with gzip.open(sql_path, "wt", encoding="utf-8") as output:
                        output.write(dump)
                    with self.assertRaisesRegex(ValueError, "redirect status_code"):
                        build_manifest(sql_path)


if __name__ == "__main__":
    unittest.main()
