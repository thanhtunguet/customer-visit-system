from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.openapi.utils import get_openapi

from .core.config import settings
from .core.database import db
from .core.middleware import tenant_context_middleware
from .core.milvus_client import milvus_client
from .core.minio_client import minio_client
from .core.task_manager import task_manager
from .routers import (auth, cameras, customers, events, files, health, jobs,
                      lease_management, sites, staff, tenants,
                      webrtc_signaling, workers_consolidated)
from .services.camera_delegation_service import camera_delegation_service
from .services.camera_proxy_service import camera_proxy_service
from .services.worker_command_service import worker_command_service
from .services.worker_monitor_service import worker_monitor_service
from .services.worker_registry import worker_registry

# Swagger / OpenAPI: server URLs and JWT Bearer; public routes override security.
OPENAPI_SERVERS = [
    {"url": "http://localhost:5173", "description": "Vite dev (proxies /v1 and /api)"},
    {"url": "http://localhost:8080", "description": "API (direct)"},
]
OPENAPI_PUBLIC_OPERATIONS: frozenset[tuple[str, str]] = frozenset(
    {
        ("post", "/v1/auth/token"),
        ("get", "/v1/health"),
        ("get", "/v1/health/milvus"),
        ("get", "/v1/health/face-processing"),
    }
)
_OPENAPI_HTTP_METHODS = frozenset(
    {"get", "post", "put", "patch", "delete", "head", "options"}
)


async def initialize_camera_proxy():
    """Initialize camera proxy service for worker delegation"""
    try:
        await camera_proxy_service.initialize()
        logging.info(
            "Camera proxy service initialized - cameras are managed by workers"
        )
    except Exception as e:
        logging.error(f"Failed to initialize camera proxy service: {e}")


# Application lifespan management
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup

    # Initialize database in development mode
    if settings.env == "dev":
        try:
            from .core.db_init import init_database

            await init_database(drop_existing=False)
            logging.info("Database initialization completed")
        except Exception as e:
            logging.error(f"Failed to initialize database: {e}")
            # Continue startup even if DB init fails - tables might already exist

    try:
        await milvus_client.connect()
        logging.info("Connected to Milvus")
    except Exception as e:
        logging.warning(f"Failed to connect to Milvus: {e}")

    try:
        await minio_client.setup_buckets()
        logging.info("Connected to MinIO")
    except Exception as e:
        logging.warning(f"Failed to connect to MinIO: {e}")

    # Initialize camera proxy service
    await initialize_camera_proxy()

    # Start task manager
    await task_manager.start()
    logging.info("Task manager started")

    # Start worker monitoring service
    try:
        await worker_monitor_service.start()
        logging.info("Started worker monitoring service")
    except Exception as e:
        logging.warning(f"Failed to start worker monitoring service: {e}")

    # Start worker registry service
    try:
        await worker_registry.start()
        logging.info("Started worker registry service")
    except Exception as e:
        logging.warning(f"Failed to start worker registry service: {e}")

    # Start worker command service
    try:
        await worker_command_service.start()
        logging.info("Started worker command service")
    except Exception as e:
        logging.warning(f"Failed to start worker command service: {e}")

    # Start camera delegation service
    try:
        await camera_delegation_service.start()
        logging.info("Started camera delegation service")
    except Exception as e:
        logging.warning(f"Failed to start camera delegation service: {e}")

    # Start assignment service (lease-based delegation)
    try:
        from .services.assignment_service import assignment_service

        await assignment_service.start()
        logging.info("Started lease-based assignment service")
    except Exception as e:
        logging.warning(f"Failed to start assignment service: {e}")

    logging.info("API startup completed")

    yield

    # Shutdown - execute cleanup operations concurrently with timeouts
    logging.info("Starting graceful shutdown...")

    # Create shutdown tasks with timeouts
    async def cleanup_cameras():
        try:
            await camera_proxy_service.shutdown()
            logging.info("Cleaned up camera proxy service")
        except Exception as e:
            logging.error(f"Failed to cleanup camera proxy service: {e}")

    # Service cleanup task
    async def cleanup_services():
        try:
            await task_manager.stop()
            await worker_monitor_service.stop()
            from .services.assignment_service import assignment_service
            await assignment_service.stop()
            await worker_registry.stop()
            await worker_command_service.stop()
            await camera_delegation_service.stop()
            await milvus_client.disconnect()
            await db.close()
            logging.info("Successfully disconnected from services")
        except Exception as e:
            logging.error(f"Error during service shutdown: {e}")

    # Run cleanup tasks with timeout
    try:
        await asyncio.wait_for(
            asyncio.gather(
                cleanup_cameras(), cleanup_services(), return_exceptions=True
            ),
            timeout=3.0,  # 3 second total shutdown timeout
        )
    except asyncio.TimeoutError:
        logging.warning("Shutdown timeout reached, forcing exit")
    except Exception as e:
        logging.error(f"Error during shutdown: {e}")

    logging.info("Shutdown completed")


app = FastAPI(
    title="Customer Visits API",
    version="0.1.0",
    openapi_url="/v1/openapi.json" if settings.swagger_ui_enabled else None,
    docs_url="/api/docs" if settings.swagger_ui_enabled else None,
    redoc_url="/redoc" if settings.swagger_ui_enabled else None,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.middleware("http")(tenant_context_middleware)

# Include routers
app.include_router(health.router)
app.include_router(auth.router)
app.include_router(tenants.router)
app.include_router(sites.router)
app.include_router(cameras.router)
app.include_router(staff.router)
app.include_router(customers.router)
app.include_router(events.router)
app.include_router(jobs.router)
app.include_router(files.router)

# NEW: Consolidated Worker API - replaces fragmented worker endpoints
app.include_router(workers_consolidated.router)

app.include_router(webrtc_signaling.router)

# OLD: Redundant worker endpoints - TODO: Remove after migration testing
# app.include_router(workers.router)                    # Redundant: database-backed worker management
# app.include_router(worker_registry_router.router)     # Redundant: in-memory worker registry
# app.include_router(worker_camera_management.router)   # Redundant: camera management now in consolidated API

app.include_router(lease_management.router)


def custom_openapi() -> dict:
    if app.openapi_schema:
        return app.openapi_schema
    schema = get_openapi(
        title=app.title,
        version=app.version,
        openapi_version=app.openapi_version,
        description=app.description,
        routes=app.routes,
        servers=OPENAPI_SERVERS,
    )
    components = schema.setdefault("components", {})
    schemes = components.setdefault("securitySchemes", {})
    schemes["BearerAuth"] = {
        "type": "http",
        "scheme": "bearer",
        "bearerFormat": "JWT",
        "description": "Obtain a token via POST /v1/auth/token (password or API key grant).",
    }
    schema["security"] = [{"BearerAuth": []}]
    paths = schema.get("paths") or {}
    for path, path_item in paths.items():
        if not isinstance(path_item, dict):
            continue
        for method, operation in path_item.items():
            m = method.lower()
            if m not in _OPENAPI_HTTP_METHODS or not isinstance(operation, dict):
                continue
            if (m, path) in OPENAPI_PUBLIC_OPERATIONS:
                operation["security"] = []
    app.openapi_schema = schema
    return app.openapi_schema


app.openapi = custom_openapi  # type: ignore[method-assign]


# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host=settings.host, port=settings.port)
