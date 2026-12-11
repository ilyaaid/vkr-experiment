const items = Array.from({ length: 24 }, (_, i) => ({
  id: i + 1,
  title: `Материал ${String(i + 1).padStart(2, "0")}`,
  description:
    "Краткое описание одинакового содержимого для сравнения способов рендеринга.",
}));

export default { title: "Каталог исследовательских материалов", items };
