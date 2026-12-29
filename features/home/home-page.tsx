import { HomeAlbumsSection } from './home-albums-section';
import { HomeClubSection } from './home-club-section';
import { HomeMatchCenterSection } from './home-match-center-section';
import { HomeNewsSection } from './home-news-section';
import { HomeRosterSection } from './home-roster-section';
import type { HomePageData } from './home-selectors';
import { HomeVisitSection } from './home-visit-section';

export function HomePageSections({ data }: { data: HomePageData }) {
  return (
    <>
      <HomeMatchCenterSection
        matchState={data.matchState}
        topScorers={data.topScorers}
      />
      <HomeClubSection
        hero={data.hero}
        corePlayers={data.corePlayers}
        clubTotals={data.clubTotals}
      />
      <HomeRosterSection corePlayers={data.corePlayers} />
      <HomeNewsSection news={data.news} />
      <HomeAlbumsSection albums={data.albums} />
      <HomeVisitSection hero={data.hero} albums={data.albums} />
    </>
  );
}
