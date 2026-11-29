FROM node:22-bookworm

# git lets the agent commit inside the worktree. gh is left out on purpose:
# only the host-side script talks to GitHub.
RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    curl \
    ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# Puts the pnpm shim on PATH. Corepack reads the version from the
# "packageManager" field of the worktree's package.json.
RUN corepack enable
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0

# `sandcastle docker build-image` passes the host UID/GID so files the agent
# writes into the bind-mounted worktree belong to the host user.
ARG AGENT_UID=1000
ARG AGENT_GID=1000

# Rename the base image's "node" user to "agent" and align UID/GID.
RUN groupmod -o -g $AGENT_GID node && usermod -o -u $AGENT_UID -g $AGENT_GID -d /home/agent -m -l agent node
USER ${AGENT_UID}:${AGENT_GID}

RUN curl -fsSL https://claude.ai/install.sh | bash
ENV PATH="/home/agent/.local/bin:$PATH"

# Bakes the pinned pnpm into the image so a sandbox doesn't download it on every
# start. Keep in step with "packageManager" in package.json; a mismatch only
# costs that download.
RUN corepack prepare pnpm@11.0.3 --activate

WORKDIR /home/agent

# Sandcastle bind-mounts the ticket worktree and switches into it at container start.
ENTRYPOINT ["sleep", "infinity"]
