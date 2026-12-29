import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import { HomeHeroSection } from '@/components/goldgetters/sections/home-hero-section';
import { loadHomePageData } from '@/features/home/home-data';
import { HomePageSections } from '@/features/home/home-page';

export const revalidate = 3600;

export default async function HomePage() {
  const data = await loadHomePageData();

  return (
    <GoldgettersStage variant="canvas">
      <HomeHeroSection />
      <HomePageSections data={data} />
    </GoldgettersStage>
  );
}
