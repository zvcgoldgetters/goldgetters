import { Attendees } from './Attendees';

export default async function RsvpPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <section>
      <h1>Wie komt er?</h1>
      <Attendees id={id} />
    </section>
  );
}
