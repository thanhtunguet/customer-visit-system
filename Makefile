PY ?= python3
API_VENV ?= apps/api/.venv
WORKER_VENV ?= apps/worker/.venv
COMMON_PKG ?= packages/python/common
PYTHONPATH_COMMON ?= $(abspath $(COMMON_PKG))

.PHONY: dev-up dev-down fmt lint test e2e buildx openapi api-dev worker-dev web-dev \
	api-deps worker-deps deps api-dev-deps worker-dev-deps dev-deps check-deps \
	db-init db-reset db-fresh init-admin reset-password list-users

api-deps:
	@$(PY) -m venv $(API_VENV) || true
	@$(API_VENV)/bin/python -m pip install --upgrade pip setuptools wheel
	@$(API_VENV)/bin/pip install -r apps/api/requirements.txt
	@$(API_VENV)/bin/pip install -e $(COMMON_PKG)

worker-deps:
	@$(PY) -m venv $(WORKER_VENV) || true
	@$(WORKER_VENV)/bin/python -m pip install --upgrade pip setuptools wheel
	@$(WORKER_VENV)/bin/pip install -r apps/worker/requirements.txt
	@$(WORKER_VENV)/bin/pip install -e $(COMMON_PKG)

deps: api-deps worker-deps

api-dev-deps: api-deps
	@$(API_VENV)/bin/pip install pytest pytest-asyncio pytest-mock pytest-cov ruff black isort mypy aiosqlite

worker-dev-deps: worker-deps
	@$(WORKER_VENV)/bin/pip install pytest pytest-asyncio pytest-mock pytest-cov ruff black isort mypy

dev-deps: api-dev-deps worker-dev-deps

check-deps: deps
	@$(API_VENV)/bin/python -m pip check
	@$(WORKER_VENV)/bin/python -m pip check

dev-up:
	@echo "Docker dev-up deprecated on macOS. Use 'make api-dev' 'make web-dev' 'make worker-dev' in separate terminals."

dev-down:
	@echo "Nothing to stop in script-driven dev."

fmt: api-dev-deps
	@echo "Formatting Python..."
	@$(API_VENV)/bin/black apps/api apps/worker packages/python/common

lint: dev-deps
	@echo "Linting API Python..."
	@$(API_VENV)/bin/ruff check apps/api packages/python/common
	@echo "Linting Worker Python..."
	@$(WORKER_VENV)/bin/ruff check apps/worker packages/python/common
	@echo "Checking Python formatting/import ordering..."
	@$(API_VENV)/bin/black --check apps/api apps/worker packages/python/common
	@$(API_VENV)/bin/isort --check-only apps/api apps/worker packages/python/common

test: dev-deps
	@echo "Running API tests..."
	@PYTHONPATH=$(PYTHONPATH_COMMON) $(API_VENV)/bin/pytest apps/api/tests -v
	@echo "Running Worker tests..."
	@PYTHONPATH=$(PYTHONPATH_COMMON) $(WORKER_VENV)/bin/pytest apps/worker/tests -v

e2e:
	bash scripts/e2e_demo.sh

buildx:
	docker buildx bake --pull --progress=plain

openapi: api-deps
	PYTHONPATH=$(PYTHONPATH_COMMON) $(API_VENV)/bin/python apps/api/tools/export_openapi.py

api-dev: api-deps
	bash scripts/dev/api_dev.sh

worker-dev: worker-deps
	@bash scripts/dev/worker_dev.sh $(W) $(C)

web-dev:
	bash scripts/dev/web_dev.sh

# Database management
db-init: api-deps
	@echo "Initializing database..."
	@PYTHONPATH=$(PYTHONPATH_COMMON) $(API_VENV)/bin/python apps/api/scripts/db_manage.py init

db-reset: api-deps
	@echo "Resetting database (will drop all data)..."
	@PYTHONPATH=$(PYTHONPATH_COMMON) $(API_VENV)/bin/python apps/api/scripts/db_manage.py reset --force

db-fresh: api-deps
	@echo "Fresh database setup (dropping all existing data)..."
	@PYTHONPATH=$(PYTHONPATH_COMMON) $(API_VENV)/bin/python apps/api/scripts/db_manage.py fresh --force

# Admin account management
init-admin: api-deps
	@cd apps/api && bash scripts/init-admin.sh create-admin

reset-password: api-deps
	@cd apps/api && bash scripts/init-admin.sh reset-password $(username) $(password)

list-users: api-deps
	@cd apps/api && bash scripts/init-admin.sh list-users
