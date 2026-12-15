from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "51594d86dcd9"
down_revision: str | None = "e00bbf48a74e"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("workspaces", sa.Column("description", sa.String(length=500), nullable=True))


def downgrade() -> None:
    op.drop_column("workspaces", "description")
