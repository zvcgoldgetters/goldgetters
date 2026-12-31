import { render, screen } from '@testing-library/react';
import type { JSONFieldClient } from 'payload';
import { describe, expect, it } from 'vitest';
import { UserRolesCell } from './UserRolesCell';

const cellField = { name: 'roles', type: 'json' } as JSONFieldClient;

describe('UserRolesCell', () => {
  it('renders readable role labels and falls back to raw unknown values', () => {
    render(
      <UserRolesCell
        cellData={['administrator', 'team-manager', 'custom-role']}
        collectionSlug="users"
        field={cellField}
        rowData={{}}
      />,
    );

    expect(
      screen.getByText('Beheerder, Ploegverantwoordelijke, custom-role'),
    ).toBeTruthy();
  });

  it('returns null when cellData is not an array', () => {
    const { container } = render(
      <UserRolesCell
        cellData="member"
        collectionSlug="users"
        field={cellField}
        rowData={{}}
      />,
    );

    expect(container.firstChild).toBeNull();
  });
});
