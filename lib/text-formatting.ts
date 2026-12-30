const MAX_INITIALS_PARTS = 2;

/** Build compact initials from a person's display name. */
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return 'ZV';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, MAX_INITIALS_PARTS).toUpperCase();
  }
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

/** Build compact initials for a team name. */
export function getTeamInitials(name: string | null): string {
  const parts = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, MAX_INITIALS_PARTS).toUpperCase();
  }
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

/** Format the number of photos in the site's language. */
export function formatPhotoCount(count: number): string {
  return `${count} ${count === 1 ? 'foto' : "foto's"}`;
}
