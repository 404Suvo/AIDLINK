"""add_device_commands_and_availability

Revision ID: 7a8b9c0d1e2f
Revises: 59e10206588f
Create Date: 2026-11-30 07:22:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '7a8b9c0d1e2f'
down_revision: Union[str, Sequence[str], None] = '59e10206588f'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'device_commands',
        sa.Column('device_id', sa.String(length=36), nullable=False),
        sa.Column('command_id', sa.String(length=64), nullable=False),
        sa.Column('command_type', sa.String(length=64), nullable=False),
        sa.Column('command_payload', sa.String(length=1024), nullable=True),
        sa.Column('requested_by', sa.String(length=36), nullable=True),
        sa.Column('execution_status', sa.String(length=32), nullable=False),
        sa.Column('response_message', sa.String(length=512), nullable=True),
        sa.Column('acknowledged_at', sa.DateTime(), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(), nullable=False),
        sa.Column('updated_at', sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(['device_id'], ['devices.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['requested_by'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_device_commands_command_id'), 'device_commands', ['command_id'], unique=True)
    op.create_index(op.f('ix_device_commands_device_id'), 'device_commands', ['device_id'], unique=False)

    op.create_table(
        'device_availability_logs',
        sa.Column('device_id', sa.String(length=36), nullable=False),
        sa.Column('status', sa.String(length=32), nullable=False),
        sa.Column('reason', sa.String(length=128), nullable=True),
        sa.Column('timestamp', sa.DateTime(), nullable=False),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(), nullable=False),
        sa.Column('updated_at', sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(['device_id'], ['devices.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_device_availability_logs_device_id'), 'device_availability_logs', ['device_id'], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f('ix_device_availability_logs_device_id'), table_name='device_availability_logs')
    op.drop_table('device_availability_logs')
    op.drop_index(op.f('ix_device_commands_device_id'), table_name='device_commands')
    op.drop_index(op.f('ix_device_commands_command_id'), table_name='device_commands')
    op.drop_table('device_commands')
