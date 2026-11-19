"""Model layer: one interface per task (base.py), gpu/cpu/mock implementations,
chosen by MODEL_PROFILE through registry.py. Nothing outside this package
imports a model library."""
