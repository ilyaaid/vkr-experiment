# Стенд сравнения CSR и SSR

Одно приложение Next.js с двумя вариантами одной страницы (`/csr` и `/ssr`) и браузерный раннер Playwright, который измеряет LCP.

## Запуск

Нужны Docker Desktop и `make`. Из корня проекта:

```bash
make experiment
```

Команда собирает контейнеры, выполняет измерения, сохраняет файлы в `results/` и останавливает контейнеры. Повторный запуск перезаписывает предыдущие результаты.

## Конфигурация

В [`config/experiment.json`](config/experiment.json) задаются:

- `repetitions`, `aa_repetitions` — число основных и A/A-прогонов;
- `network` — задержка и скорость передачи данных;
- `viewport` — размер окна браузера;
- `routes`, `base_url` — адреса страниц;
- `seed` — порядок прогонов; `navigation_timeout_ms` — предел ожидания страницы.

## Структура

```text
app/          Next.js: страницы CSR/SSR и общие данные
runner/       Playwright: измерения и анализ
config/       параметры эксперимента
results/      результаты запусков
compose.yaml  контейнеры приложения и раннера
Makefile      команда запуска
```

## Результаты

- `results/raw/*.json` — отдельные измерения и условия каждого прогона;
- `results/processed/runs.csv` — все измерения в одной таблице;
- `results/processed/summary.json` — сводные показатели CSR, SSR и A/A;
- `results/processed/lcp.svg` — график LCP по прогонам.
