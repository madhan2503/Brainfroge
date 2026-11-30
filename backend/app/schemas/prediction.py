from typing import Literal

from pydantic import BaseModel, Field


class PredictionRequest(BaseModel):
    taluk: str = Field(default="erode", min_length=2, max_length=80)
    horizon_days: Literal[1, 3, 7] = 3
