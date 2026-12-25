import { BodyText } from '@/components/goldgetters/design/typography';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { PublicOpponentStatsRow } from './data';

export function OpponentsTable({
  opponents,
}: {
  opponents: readonly PublicOpponentStatsRow[];
}) {
  if (opponents.length === 0) {
    return (
      <BodyText size="base" tone="muted">
        Er zijn nog geen uitslagen per tegenstander beschikbaar.
      </BodyText>
    );
  }

  return (
    <div
      role="region"
      aria-label="Statistieken per tegenstander"
      tabIndex={0}
      className="overflow-x-auto rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <Table containerClassName="overflow-visible">
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Tegenstander</TableHead>
            <TableHead scope="col" className="text-right">
              Gespeeld
            </TableHead>
            <TableHead scope="col" className="text-right">
              Gewonnen
            </TableHead>
            <TableHead scope="col" className="text-right">
              Gelijk
            </TableHead>
            <TableHead scope="col" className="text-right">
              Verloren
            </TableHead>
            <TableHead scope="col" className="text-right">
              Doelpunten voor
            </TableHead>
            <TableHead scope="col" className="text-right">
              Doelpunten tegen
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {opponents.map((opponent) => (
            <TableRow key={opponent.opponentId}>
              <TableCell>{opponent.opponentName}</TableCell>
              <TableCell className="text-right">
                {opponent.matchCount}
              </TableCell>
              <TableCell className="text-right">{opponent.wins}</TableCell>
              <TableCell className="text-right">{opponent.draws}</TableCell>
              <TableCell className="text-right">{opponent.losses}</TableCell>
              <TableCell className="text-right">{opponent.goalsFor}</TableCell>
              <TableCell className="text-right">
                {opponent.goalsAgainst}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
