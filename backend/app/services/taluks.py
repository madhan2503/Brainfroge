from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Taluk

TALUKS = [
    ("erode", "Erode", "ஈரோடு", 11.3692044, 77.6766269, 10317248),
    ("modakkurichi", "Modakkurichi", "மொடக்குறிச்சி", 11.2119336, 77.7462052, 10317246),
    ("kodumudi", "Kodumudi", "கொடுமுடி", 11.1338134, 77.8342185, 10317245),
    ("perundurai", "Perundurai", "பெருந்துறை", 11.2590986, 77.5460636, 10317247),
    ("bhavani", "Bhavani", "பவானி", 11.4995804, 77.6480674, 10317249),
    ("anthiyur", "Anthiyur", "அந்தியூர்", 11.7144457, 77.5679387, 10317250),
    (
        "gobichettipalayam",
        "Gobichettipalayam",
        "கோபிச்செட்டிப்பாளையம்",
        11.4500997,
        77.4426188,
        10317251,
    ),
    (
        "sathyamangalam",
        "Sathyamangalam",
        "சத்தியமங்கலம்",
        11.5523741,
        77.2653758,
        10317254,
    ),
    ("thalavadi", "Thalavadi", "தாளவாடி", 11.6645354, 77.0450286, 10317253),
    ("nambiyur", "Nambiyur", "நம்பியூர்", 11.3614838, 77.3501984, 10317252),
]


def seed_taluks(db: Session) -> None:
    changed = False
    for slug, name, name_ta, latitude, longitude, relation in TALUKS:
        taluk = db.scalar(select(Taluk).where(Taluk.slug == slug))
        if taluk is None:
            db.add(
                Taluk(
                    slug=slug,
                    name=name,
                    name_ta=name_ta,
                    latitude=latitude,
                    longitude=longitude,
                    osm_relation=relation,
                    boundary_verified=True,
                )
            )
            changed = True
        elif (
            taluk.latitude != latitude
            or taluk.longitude != longitude
            or taluk.osm_relation != relation
            or taluk.name_ta != name_ta
        ):
            taluk.latitude = latitude
            taluk.longitude = longitude
            taluk.osm_relation = relation
            taluk.name_ta = name_ta
            changed = True
    if changed:
        db.commit()


def get_taluk(db: Session, name: str) -> Taluk:
    normalized = name.strip().casefold().replace(" ", "-")
    taluk = db.scalar(
        select(Taluk).where(
            (Taluk.slug == normalized) | (Taluk.name.ilike(name.strip()))
        )
    )
    if taluk is None:
        raise HTTPException(status_code=404, detail=f"Unknown Erode taluk: {name}")
    return taluk
