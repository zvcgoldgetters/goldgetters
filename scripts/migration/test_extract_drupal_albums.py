import unittest

from extract_drupal_albums import extract_albums

FIXTURE = b"""
CREATE TABLE `node` (
  `nid` int(10) unsigned NOT NULL,
  `type` varchar(32) NOT NULL,
  `title` varchar(255) NOT NULL,
  `uid` int(11) NOT NULL,
  `status` int(11) NOT NULL,
  `created` int(11) NOT NULL,
  `changed` int(11) NOT NULL
);
CREATE TABLE `field_data_field_fotoalbum_fotos` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_fotoalbum_fotos_fid` int(10) unsigned
);
CREATE TABLE `field_data_field_datum_van_evenement` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_datum_van_evenement_value` varchar(32)
);
CREATE TABLE `field_data_field_fotoalbum_fotograaf` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_fotoalbum_fotograaf_uid` int(10) unsigned
);
CREATE TABLE `field_data_field_fotoalbum_wedstrijd` (
  `entity_type` varchar(128) NOT NULL,
  `bundle` varchar(128) NOT NULL,
  `deleted` tinyint(4) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `delta` int(10) unsigned NOT NULL,
  `field_fotoalbum_wedstrijd_nid` int(10) unsigned
);
INSERT INTO `node` VALUES
  (149, 'fotoalbum', 'Zeug - Goldgetters', 10, 1, 1700000000, 1700000100),
  (150, 'fotoalbum', 'Draft Album', 10, 0, 1700000000, 1700000200);
INSERT INTO `field_data_field_fotoalbum_fotos` VALUES
  ('node', 'fotoalbum', 0, 149, 1, 502),
  ('node', 'fotoalbum', 0, 149, 0, 501);
INSERT INTO `field_data_field_datum_van_evenement` VALUES
  ('node', 'fotoalbum', 0, 149, 0, '2012-07-15 13:00:00');
INSERT INTO `field_data_field_fotoalbum_fotograaf` VALUES
  ('node', 'fotoalbum', 0, 149, 0, 20);
INSERT INTO `field_data_field_fotoalbum_wedstrijd` VALUES
  ('node', 'fotoalbum', 0, 149, 0, 73);
"""


class AlbumExtractionTests(unittest.TestCase):
    def test_extracts_published_albums_with_ordered_photos_and_match(self):
        records, report = extract_albums(FIXTURE)
        self.assertEqual(report['album_count'], 1)
        self.assertEqual(report['photo_reference_count'], 2)
        album = records[0]
        self.assertEqual(album['source_id'], '149')
        self.assertEqual(album['data']['title'], 'Zeug - Goldgetters')
        self.assertEqual(album['data']['eventDate'], '2012-07-15T13:00:00.000Z')
        self.assertEqual(album['data']['_status'], 'published')
        photo_ids = [r['source_id'] for r in album['references'] if r['field'] == 'photos']
        self.assertEqual(photo_ids, ['501', '502'])
        match_refs = [r for r in album['references'] if r['field'] == 'match']
        self.assertEqual(match_refs[0]['source_id'], '73')

    def test_skip_user_refs_omits_owner_and_photographer(self):
        records, _ = extract_albums(FIXTURE, skip_user_refs=True)
        fields = [r['field'] for r in records[0]['references']]
        self.assertNotIn('owner', fields)
        self.assertNotIn('photographer', fields)


if __name__ == '__main__':
    unittest.main()
