.PHONY: experiment down
experiment:
	@mkdir -p results
	@GIT_COMMIT=$$(git rev-parse HEAD 2>/dev/null || echo unknown) HOST_DESCRIPTION="$$(uname -srm)" docker compose up --build --abort-on-container-exit --exit-code-from runner; code=$$?; docker compose down; exit $$code

down:
	docker compose down
