import catalog from "../lib/catalogData";
import Catalog from "../lib/CatalogView";

export async function getServerSideProps() {
  return { props: { catalog } };
}

export default function SSR({ catalog }) {
  return <Catalog catalog={catalog} />;
}
