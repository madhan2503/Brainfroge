from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models import Taluk
from app.services.taluks import get_taluk
from app.services.weather import get_forecast

router = APIRouter(prefix="/api/taluks", tags=["taluks"])


def _taluk_response(taluk: Taluk) -> dict:
    return {
        "id": taluk.id,
        "slug": taluk.slug,
        "name": taluk.name,
        "name_ta": taluk.name_ta,
        "latitude": taluk.latitude,
        "longitude": taluk.longitude,
        "osm_relation": taluk.osm_relation,
        "boundary_available": taluk.boundary_verified,
        "boundary_source": taluk.boundary_source,
    }


@router.get("")
def list_taluks(db: Session = Depends(get_db)) -> list[dict]:
    return [
        _taluk_response(taluk)
        for taluk in db.scalars(select(Taluk).order_by(Taluk.name))
    ]


@router.get("/{taluk_name}/weather")
async def taluk_weather(
    taluk_name: str,
    db: Session = Depends(get_db),
) -> dict:
    taluk = get_taluk(db, taluk_name)
    forecast = await get_forecast(db, taluk)
    forecast["taluk"] = _taluk_response(taluk)
    return forecast
