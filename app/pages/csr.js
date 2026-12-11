import { useEffect, useState } from "react";
import Catalog from "../lib/CatalogView";

export default function CSR() {
  const [catalog, setCatalog] = useState(null);
  useEffect(() => {
    fetch("/api/catalog", { cache: "no-store" })
      .then((r) => r.json())
      .then(setCatalog);
  }, []);
  return catalog ? (
    <Catalog catalog={catalog} />
  ) : (
    <main>
      <p>Загрузка каталога…</p>
    </main>
  );
}
