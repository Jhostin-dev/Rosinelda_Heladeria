import "./operations.css";

export default function LoadingOperations() {
  return <main id="contenido" className="ops-workspace">
    <section className="shell ops-loading" role="status" aria-busy="true">
      <h1>Cargando administración…</h1>
      <div aria-hidden className="ops-loading-preview" />
    </section>
  </main>;
}
