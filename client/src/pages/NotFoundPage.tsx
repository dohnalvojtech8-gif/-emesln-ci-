import { Card, EmptyState, LinkButton } from '../components';

export function NotFoundPage() {
  return (
    <Card>
      <EmptyState
        title="Stránka nenalezena"
        text="Tahle stránka v Našem domově neexistuje."
        action={
          <LinkButton to="/" variant="primary">
            Zpět na přehled
          </LinkButton>
        }
      />
    </Card>
  );
}
