"""Private deletion authority for newly created checks."""
from alembic import op
import sqlalchemy as sa

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("checks", sa.Column("delete_token_hash", sa.String(64), nullable=True))


def downgrade() -> None:
    op.drop_column("checks", "delete_token_hash")
