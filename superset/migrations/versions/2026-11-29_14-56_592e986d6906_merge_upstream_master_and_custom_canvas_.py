# Licensed to the Apache Software Foundation (ASF) under one
# or more contributor license agreements.  See the NOTICE file
# distributed with this work for additional information
# regarding copyright ownership.  The ASF licenses this file
# to you under the Apache License, Version 2.0 (the
# "License"); you may not use this file except in compliance
# with the License.  You may obtain a copy of the License at
#
#   http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing,
# software distributed under the License is distributed on an
# "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
# KIND, either express or implied.  See the License for the
# specific language governing permissions and limitations
# under the License.
"""merge upstream master and custom canvas heads

Revision ID: 592e986d6906
Revises: ('7b9d2f8a6c31', 'c7a1e2b3c4d8')
Create Date: 2026-11-29 14:56:44.360455

"""

# revision identifiers, used by Alembic.
revision = '592e986d6906'
down_revision = ('7b9d2f8a6c31', 'c7a1e2b3c4d8')

from alembic import op
import sqlalchemy as sa


def upgrade():
    pass


def downgrade():
    pass
