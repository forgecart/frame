FROM mcr.microsoft.com/playwright:v1.66.1@sha256:07fc423d482c7c7f6d901f2f0ed3b1c8d091210f10d413a4ea03d8d3a24ec8d7
# The image a builder works in: the browser image that tools/browser.mjs and
# the run on GitHub name, so a page looks the same in all three, with Node
# and pnpm at the versions this repository asks for and git from the base.
# tools/factory.test.mjs holds the versions to the files that name them.
#
# The base sets PLAYWRIGHT_BROWSERS_PATH=/ms-playwright. By that word
# tools/browser.mjs knows that it is inside the image and starts the browser
# itself, without Docker.
#
# The image ends as user 1000 over an empty home and holds no key. What is
# downloaded is checked against a sum written here, and is for linux amd64.

# Node, the release of .node-version, in the place of the base's own.
ARG NODE_VERSION=24.24.0
ARG NODE_SHA256=dde10a3a9dc4b3a942ecd0aef322dd9ed3ad869eebe7988cfba8101efd6ea937
RUN cd /tmp \
  && curl -fsSLo node.tar.gz "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.gz" \
  && echo "${NODE_SHA256}  node.tar.gz" | sha256sum -c - \
  && mkdir /usr/lib/nodejs \
  && tar -C /usr/lib/nodejs --strip-components=1 --no-same-owner -xzf node.tar.gz \
  && rm node.tar.gz \
  && ln -sf /usr/lib/nodejs/bin/node /usr/lib/nodejs/bin/npm /usr/lib/nodejs/bin/npx /usr/local/bin/ \
  && [ "$(node --version)" = "v${NODE_VERSION}" ]

# pnpm, the release of packageManager in package.json: its own package, not
# corepack, which would fetch it into a home.
ARG PNPM_VERSION=10.34.10
ARG PNPM_SHA256=e1e379211d52c551571212c14ec5def5de6634ca3833e522088ae0ef9b796bc9
RUN cd /tmp \
  && curl -fsSLo pnpm.tgz "https://registry.npmjs.org/pnpm/-/pnpm-${PNPM_VERSION}.tgz" \
  && echo "${PNPM_SHA256}  pnpm.tgz" | sha256sum -c - \
  && mkdir /usr/lib/pnpm \
  && tar -C /usr/lib/pnpm --strip-components=1 --no-same-owner -xzf pnpm.tgz \
  && rm pnpm.tgz \
  && ln -s /usr/lib/pnpm/bin/pnpm.cjs /usr/local/bin/pnpm \
  && [ "$(HOME=/tmp/pnpm-home pnpm --version)" = "${PNPM_VERSION}" ] \
  && rm -rf /tmp/pnpm-home

# What a builder reads beside this repository and what does not belong into
# it: a private image, which nobody gets without a login. The files belong to
# root, so a builder reads them and cannot change them.
COPY --from=registry.forgecart.com/staging/forgecart/frame-reference@sha256:e26831cc6e37b85a883672e349bf51424e6d30dd8d666288357087bbf597b3b1 / /usr/lib/frame-reference/
RUN chmod -R a+rX,go-w /usr/lib/frame-reference

# User 1000 of the base gets an empty home; the tools above live outside it.
RUN usermod --home /home/dev "$(getent passwd 1000 | cut -d : -f 1)" \
  && install -d -o 1000 -g 1000 -m 0755 /home/dev

# /var/run as a relative link. The base has the absolute one, and the program
# that starts each step of a run does not follow an absolute link there: the
# step would wait until its time is up.
RUN ln -sfn ../run /var/run \
  && [ -d /var/run/ ]

# A script of the base that takes a person's key to another machine. Nobody
# needs it here, and the search for secrets in a new image takes its lines for
# one.
RUN rm /usr/bin/ssh-copy-id

USER 1000
