"""Run the local employment-type showcase with uvicorn scripts.serve_job_type:app."""
import os
from pathlib import Path

import joblib
from fastapi import FastAPI
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

app = FastAPI(title="JachaiPath employment-type demo")
model = joblib.load(Path(os.environ["JOB_TYPE_MODEL"]))


class Listing(BaseModel):
    title: str = Field(min_length=1, max_length=300, examples=["Part-time retail associate"])
    description: str = Field(min_length=1, max_length=20000, examples=["Weekend shifts, 16 hours per week."])


@app.get("/", include_in_schema=False)
def home():
    return RedirectResponse("/docs")


@app.post("/predict")
def predict(listing: Listing):
    """Estimate the employment type from the listing title and description."""
    text = " ".join((listing.title + " " + listing.description).casefold().split())
    return {"employmentType": str(model.predict([text])[0])}
