import { permanentRedirect } from 'next/navigation';

export default function OpponentsStatisticsRedirectPage() {
  permanentRedirect('/statistieken/all#tegenstanders');
}
