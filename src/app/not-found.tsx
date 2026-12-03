import Link from "next/link";

export default function NotFound() {
  return (
    <div className="auth-shell">
      <div className="card auth-card empty-state">
        <h1 className="card-title">Pagina niet gevonden</h1>
        <p className="muted">
          Deze pagina bestaat niet, of je hebt er geen toegang toe.
        </p>
        <Link className="btn btn-primary" href="/vandaag">
          Naar vandaag
        </Link>
      </div>
    </div>
  );
}
