#!/usr/bin/env python3
"""Extract supported published Drupal match reports into private JSON."""
from __future__ import annotations

import gzip
import json
import sys

from extract_drupal_previews import extract_match_narratives, run_cli


def extract_reports(dump: bytes):
    """Extract published wedstrijdverslag nodes and report deferred blikvanger media."""
    return extract_match_narratives(
        dump,
        bundle='wedstrijdverslag',
        match_table='field_data_field_wedstrijdverslag_wedstrijd',
        match_column='field_wedstrijdverslag_wedstrijd_nid',
        source_type='report',
        count_key='report_count',
        label='report',
        blikvanger_table='field_data_field_blikvanger',
    )


def main():
    run_cli(extract_reports, __doc__ or 'Extract Drupal match reports.')


if __name__ == '__main__':
    try:
        main()
    except (OSError, gzip.BadGzipFile, UnicodeDecodeError, json.JSONDecodeError):
        print('Error: Failed to read or decode SQL input', file=sys.stderr)
        raise SystemExit(1)
