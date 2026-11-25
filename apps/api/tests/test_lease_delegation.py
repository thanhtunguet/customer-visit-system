"""
Integration tests for lease-based camera delegation
Tests the GPT Plan implementation
"""

from datetime import datetime, timedelta

import pytest

from apps.api.app.models.database import Camera, CameraSession, CameraType, Site, Tenant
from apps.api.app.services.assignment_service import SessionState, assignment_service


@pytest.mark.asyncio
async def test_lease_based_assignment(db_session):
    """Test basic lease-based assignment flow"""

    # Setup test data
    tenant = Tenant(tenant_id="test_tenant_001", name="Test Tenant")
    db_session.add(tenant)
    site = Site(site_id=1, tenant_id=tenant.tenant_id, name="Test Site", location="Test Location")
    db_session.add(site)
    await db_session.flush()
    db_session.add(
        Camera(
            tenant_id=tenant.tenant_id,
            camera_id=1,
            site_id=site.site_id,
            name="Test Camera",
            camera_type=CameraType.WEBCAM,
            device_index=0,
            is_active=True,
        )
    )
    await db_session.commit()

    result = await assignment_service.assign_camera_with_lease(
        db=db_session,
        tenant_id=tenant.tenant_id,
        worker_id="unregistered-test-worker",
        site_id=site.site_id,
    )

    assert result is None


@pytest.mark.asyncio
async def test_lease_renewal(db_session):
    """Test lease renewal mechanism"""

    tenant, site, camera = await _create_camera(db_session, "renew")
    db_session.add(
        CameraSession(
            camera_id=camera.camera_id,
            tenant_id=tenant.tenant_id,
            site_id=site.site_id,
            worker_id="test_worker_001",
            generation=1,
            state=SessionState.ACTIVE,
            lease_expires_at=datetime.utcnow() + timedelta(seconds=90),
        )
    )
    await db_session.commit()

    result = await assignment_service.renew_lease(
        db=db_session,
        worker_id="test_worker_001",
        renewals=[{"camera_id": camera.camera_id, "generation": 1}],
    )

    assert result["renewals"][0]["status"] == "renewed"


@pytest.mark.asyncio
async def test_lease_reclaim(db_session):
    """Test expired lease reclamation"""

    tenant, site, camera = await _create_camera(db_session, "reclaim")
    db_session.add(
        CameraSession(
            camera_id=camera.camera_id,
            tenant_id=tenant.tenant_id,
            site_id=site.site_id,
            worker_id="test_worker_expired",
            generation=1,
            state=SessionState.ACTIVE,
            lease_expires_at=datetime.utcnow() - timedelta(minutes=2),
        )
    )
    await db_session.commit()

    result = await assignment_service.reclaim_expired_leases(db_session)

    assert result["reclaimed_count"] == 1


async def _create_camera(db_session, suffix):
    tenant = Tenant(tenant_id=f"test-{suffix}", name=f"Test {suffix}")
    db_session.add(tenant)
    site = Site(site_id=1, tenant_id=tenant.tenant_id, name=f"Site {suffix}")
    db_session.add(site)
    await db_session.flush()
    camera = Camera(
        tenant_id=tenant.tenant_id,
        camera_id=1,
        site_id=site.site_id,
        name=f"Camera {suffix}",
        camera_type=CameraType.WEBCAM,
        device_index=0,
    )
    db_session.add(camera)
    await db_session.flush()
    return tenant, site, camera
