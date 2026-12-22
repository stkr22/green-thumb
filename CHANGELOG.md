# Changelog

## [2.0.0](https://github.com/stkr22/green-thumb/compare/v1.1.0...v2.0.0) (2026-12-22)


### ⚠ BREAKING CHANGES

* **auth:** API tokens issued before this must be re-issued and everyone signs in once more. Minting a token needs a name and a browser session.

### Features

* **auth:** keep active browsers signed in for 30 days, configurable in the chart ([610061b](https://github.com/stkr22/green-thumb/commit/610061b40926f3f0f8e84ea1130e9d564baacf1a))
* **auth:** make single sessions and API tokens revocable ([56bad8c](https://github.com/stkr22/green-thumb/commit/56bad8c0fc64537376ecd9dd46558544855c20f7))

## [1.1.0](https://github.com/stkr22/green-thumb/compare/v1.0.1...v1.1.0) (2026-12-15)


### Features

* **ui:** greenhouse redesign with dark mode and a Today page ([cc037ce](https://github.com/stkr22/green-thumb/commit/cc037ceec7dd6ddc76cbc1673fb91e19ed9890fa))
* **ui:** greenhouse redesign with dark mode and a Today page that leads with what needs care ([34eec29](https://github.com/stkr22/green-thumb/commit/34eec29c94ae2ee507941d6d9aed9bb2025876f7))

## [1.0.1](https://github.com/stkr22/green-thumb/compare/v1.0.0...v1.0.1) (2026-11-28)


### Bug Fixes

* **plants:** sync season pace onto existing reminders when applying the default care plan ([70ba1aa](https://github.com/stkr22/green-thumb/commit/70ba1aafd8e2b4614a20192925aa0a165a69ecce))
* **plants:** sync season pace onto existing reminders when applying the default care plan ([7062693](https://github.com/stkr22/green-thumb/commit/7062693418601e24ac5e604c6cc2ffb8535bbad1))

## [1.0.0](https://github.com/stkr22/green-thumb/compare/v0.10.0...v1.0.0) (2026-11-12)


### ⚠ BREAKING CHANGES

* **api:** SESSION_SECRET_KEY needs 32+ chars; cookie writes need an X-Requested-With header; DEV_AUTH_BYPASS won't start with OIDC or Secure cookies.

### Features

* **api:** harden auth, uploads and push delivery ([8a7e2a6](https://github.com/stkr22/green-thumb/commit/8a7e2a6d97bfbebf989934331f68c787ad8afb9b))
* **web:** load pages complete, update instantly, work on phones ([d9836c8](https://github.com/stkr22/green-thumb/commit/d9836c8e3476c8444383705c2dcc83a9f69a446b))


### Documentation

* replace the never-existing compose setup with the real local flow ([b7f1f4a](https://github.com/stkr22/green-thumb/commit/b7f1f4a2084b987f2bd3d396a88d6bb4bcf96d37))

## [0.10.0](https://github.com/stkr22/green-thumb/compare/v0.9.0...v0.10.0) (2026-08-24)


### Features

* **care:** schedule care by season and by time of year ([63672a6](https://github.com/stkr22/green-thumb/commit/63672a60f6ef38988f0b0cef69eacbde5e62f8a1))
* **care:** seasonal care — season plans and annual windows ([02c007f](https://github.com/stkr22/green-thumb/commit/02c007f665171e09f069a1d285835292061285d0))
* **web:** edit seasonal pace and windows, and label what changed ([01545be](https://github.com/stkr22/green-thumb/commit/01545be50262d805501fd65a9b1149e93d7ab485))


### Bug Fixes

* **ci:** measure coverage of greenthumb instead of a nonexistent package ([f361d83](https://github.com/stkr22/green-thumb/commit/f361d8363196b36e0af96ecb3a877f28594dcb85))
* **web:** stop serving the SPA shell for missing assets and API paths ([bb15c13](https://github.com/stkr22/green-thumb/commit/bb15c1395a20d665e8038e1639ef2c284b45afe6))


### Documentation

* **care:** explain seasonal care and capture the local run recipe ([726c4a2](https://github.com/stkr22/green-thumb/commit/726c4a2bfef767721ca78d77720b7eaba3c2bdbe))

## [0.9.0](https://github.com/stkr22/green-thumb/compare/v0.8.0...v0.9.0) (2026-07-13)


### Features

* **plants:** expose due care events on the plants list ([7be1f8e](https://github.com/stkr22/green-thumb/commit/7be1f8e4b589b6561d323b534af65e27943ec6db))
* **reminders:** snooze due care actions ([4d0f6f5](https://github.com/stkr22/green-thumb/commit/4d0f6f5698271bf1c867dd8f5927d35d4acb195d))
* **web:** color-code care events and flag due care on plant cards ([a4731f3](https://github.com/stkr22/green-thumb/commit/a4731f3b0911f10c851fba67ba7889ca73fe996d))
* **web:** merge care display+actions into tappable cards, add snooze UI ([58f0211](https://github.com/stkr22/green-thumb/commit/58f0211fe17d8d62c5f1c24f60a3728c44099642))

## [0.8.0](https://github.com/stkr22/green-thumb/compare/v0.7.0...v0.8.0) (2026-07-11)


### Features

* **dashboard:** act on overdue care without leaving the dashboard ([2ea4306](https://github.com/stkr22/green-thumb/commit/2ea4306b8dc736df6edc74873111415ed48647e3))
* **journal:** growth journal on the plant detail page ([38e0557](https://github.com/stkr22/green-thumb/commit/38e0557cb001e2f44181fb969bcbc46273270700))
* **push:** native Web Push notifications alongside ntfy ([2788e2a](https://github.com/stkr22/green-thumb/commit/2788e2a453577b34063fa76146f503b24024533b))
* **pwa:** installable app with offline shell ([d4ba45f](https://github.com/stkr22/green-thumb/commit/d4ba45f5082a9aa81d997f092eb23fb085b65f75))
* **reminders:** typed event picker and next-due display ([7125ff2](https://github.com/stkr22/green-thumb/commit/7125ff2a299ce6a73c063a01895e06f5bbe19cca))
* **species:** shared species library with care profiles and default care plans ([a36a96f](https://github.com/stkr22/green-thumb/commit/a36a96fc834486c690ec2f10d66d18d18aebee1e))
* **ux:** safer deletes, sorting, accessible modals and photo controls ([a5b6855](https://github.com/stkr22/green-thumb/commit/a5b68556bfa45c623bf7af9bc23c6b6f0d8f81ec))


### Documentation

* cover species, PWA, web push, journal and dashboard quick actions ([d803a3c](https://github.com/stkr22/green-thumb/commit/d803a3cd1799d8b1052abcbf9be4786f715a40d5))

## [0.7.0](https://github.com/stkr22/green-thumb/compare/v0.6.0...v0.7.0) (2026-06-29)


### Features

* **frontend:** make the SPA usable on mobile viewports ([4c0025c](https://github.com/stkr22/green-thumb/commit/4c0025c07242be70c100a0ae0ae77d43ae601c38))
* **frontend:** make the SPA usable on mobile viewports ([44ced78](https://github.com/stkr22/green-thumb/commit/44ced781eac27fdb3dd63760087cbc3a46fcb859))

## [0.6.0](https://github.com/stkr22/green-thumb/compare/v0.5.0...v0.6.0) (2026-06-27)


### Features

* batch care reminders into a daily digest and add card quick act… ([4e8a181](https://github.com/stkr22/green-thumb/commit/4e8a181f590f5f032fe60647e8f87d0c1bceb850))
* batch care reminders into a daily digest and add card quick actions ([9e9fce5](https://github.com/stkr22/green-thumb/commit/9e9fce5395f821bcffc5897873c7374811e5388c))

## [0.5.0](https://github.com/stkr22/green-thumb/compare/v0.4.0...v0.5.0) (2026-06-25)


### Features

* mint API tokens from the Profile page ([d3b4cd5](https://github.com/stkr22/green-thumb/commit/d3b4cd50ac2c8def5098da0ae9ce754957c7a370))
* mint API tokens from the Profile page ([8517afb](https://github.com/stkr22/green-thumb/commit/8517afb33ff415f94d4f835323a475fb8a6ce97f))

## [0.4.0](https://github.com/stkr22/green-thumb/compare/v0.3.0...v0.4.0) (2026-06-23)


### Features

* add bearer API tokens for headless access ([d951809](https://github.com/stkr22/green-thumb/commit/d9518094beffc2ba9f028c15826f2ab98b733646))
* add bearer API tokens for headless access ([4b0fdc9](https://github.com/stkr22/green-thumb/commit/4b0fdc965b776983796f2c28dcde4f942d7af19f))

## [0.3.0](https://github.com/stkr22/green-thumb/compare/v0.2.0...v0.3.0) (2026-06-22)


### Features

* serve the SPA from the backend, drop the frontend workload ([ac11c9e](https://github.com/stkr22/green-thumb/commit/ac11c9ec92381803753fc0ba04d4556ecbe75a76))
* serve the SPA from the backend, drop the frontend workload ([382e27b](https://github.com/stkr22/green-thumb/commit/382e27bb325e0c5bc45e8bab9e7fbc0bddcf100a))

## [0.2.0](https://github.com/stkr22/green-thumb/compare/v0.1.1...v0.2.0) (2026-06-22)


### Features

* remove FloraCodex integration ([6c03e85](https://github.com/stkr22/green-thumb/commit/6c03e85806b1958bd0306f81c4baa90e383aa717))
* remove FloraCodex integration ([bb4cbaa](https://github.com/stkr22/green-thumb/commit/bb4cbaab61d4c5bd4742a0ed27db3cef7c11723a))

## [0.1.1](https://github.com/stkr22/green-thumb/compare/v0.1.0...v0.1.1) (2026-06-16)


### Bug Fixes

* align uv version so container build reads the lockfile ([763d3a3](https://github.com/stkr22/green-thumb/commit/763d3a3818d2987d867a5fccb6ceb96d6c5d8bd6))
* correct uv.lock extra-files jsonpath to use .value in filter ([b83c3b7](https://github.com/stkr22/green-thumb/commit/b83c3b78430179e1058244004dc434d5bd3db34d))
* correct uv.lock extra-files jsonpath to use .value in filter ([b7a76b3](https://github.com/stkr22/green-thumb/commit/b7a76b3b90c6a81052545c818b67d94f1b213f15))
* regenerate uv.lock for greenthumb 0.1.0 so the container build passes ([fe6f1d5](https://github.com/stkr22/green-thumb/commit/fe6f1d55a17717c55b5db0fc0ed19f1215c23633))

## 0.1.0 (2026-06-16)


### Features

* FastAPI backend for Green Thumb plant care tracker ([8867422](https://github.com/stkr22/green-thumb/commit/8867422577584e4b413c347009497af23f262fb1))
* React SPA frontend for Green Thumb ([efdab28](https://github.com/stkr22/green-thumb/commit/efdab28f7efda104f78b0ef5a99c8d30cab00f23))


### Bug Fixes

* copy README.md and LICENSE into container build stage ([e79f40d](https://github.com/stkr22/green-thumb/commit/e79f40d9e4d70bf0174f17ca0f167e8b59ba8632))


### Documentation

* project README, architecture, setup, and operations guides ([a3fc78f](https://github.com/stkr22/green-thumb/commit/a3fc78fc674194a5e90272ac949a9cdf547ef393))
