import Band from '../components/Band';
import { ButtonLink } from '../components/ui';
import '../styles/app.css';

export default function LostPage() {
  return (
    <main className="lost">
      <Band crop="tomato" title="Nothing grows here" action={<ButtonLink to="/">Go to the home page</ButtonLink>}>This page does not exist.</Band>
    </main>
  );
}
