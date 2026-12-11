import styles from "./Catalog.module.css";

export default function Catalog({ catalog }) {
  return (
    <main className={styles.main} data-testid="content">
      <h1 className={styles.hero} data-testid="hero">
        {catalog.title}
      </h1>
      <p className={styles.intro}>
        Одинаковые данные и оформление для CSR и SSR.
      </p>
      <section className={styles.grid} aria-label="Материалы">
        {catalog.items.map((item) => (
          <article className={styles.card} key={item.id}>
            <h2>{item.title}</h2>
            <p>{item.description}</p>
          </article>
        ))}
      </section>
    </main>
  );
}
