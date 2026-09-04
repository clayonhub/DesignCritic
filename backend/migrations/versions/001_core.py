from alembic import op
import sqlalchemy as sa

revision = "001"
down_revision = None


def upgrade():
    op.create_table(
        "users",
        sa.Column("id", sa.String, primary_key=True),
        sa.Column("subject", sa.String, unique=True),
        sa.Column("created", sa.DateTime(timezone=True)),
    )
    op.create_table(
        "sessions",
        sa.Column("id", sa.String, primary_key=True),
        sa.Column("owner", sa.String, sa.ForeignKey("users.id"), index=True),
        sa.Column("expires", sa.Integer),
    )
    op.create_table(
        "records",
        sa.Column("id", sa.String, primary_key=True),
        sa.Column("owner", sa.String, sa.ForeignKey("users.id"), index=True),
        sa.Column("kind", sa.String, index=True),
        sa.Column("parent", sa.String, sa.ForeignKey("records.id"), index=True),
        sa.Column("version", sa.Integer),
        sa.Column("data", sa.JSON, nullable=False),
        sa.Column("created", sa.DateTime(timezone=True), index=True),
        sa.UniqueConstraint("parent", "kind", "version"),
    )


def downgrade():
    for t in ("records", "sessions", "users"):
        op.drop_table(t)
