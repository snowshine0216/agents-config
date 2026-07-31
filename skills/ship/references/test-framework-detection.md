# Test Framework Detection

Detect the project's test framework by inspecting common config files. Use the FIRST match.

## Node / TypeScript / JavaScript

| Check | Framework | Run command |
|-------|-----------|-------------|
| `vitest.config.*` exists | Vitest | `npm test` (if scripts.test set) or `npx vitest run` |
| `jest.config.*` exists | Jest | `npm test` or `npx jest` |
| `package.json` has `"vitest"` in devDependencies | Vitest | `npm test` |
| `package.json` has `"jest"` in devDependencies | Jest | `npm test` |
| `package.json` has `"mocha"` in devDependencies | Mocha | `npm test` |
| `package.json` `"test"` script exists (any other framework) | Custom | `npm test` |

Prefer `pnpm test` / `yarn test` if `pnpm-lock.yaml` / `yarn.lock` is present.

## Python

| Check | Framework | Run command |
|-------|-----------|-------------|
| `pytest.ini` or `pyproject.toml` has `[tool.pytest.ini_options]` | pytest | `pytest` |
| `tests/` dir with `test_*.py` files | pytest (likely) | `pytest` |
| `setup.cfg` has `[tool:pytest]` | pytest | `pytest` |
| `*_test.py` only, no pytest config | unittest | `python -m unittest discover` |
| `tox.ini` | tox | `tox` |

Use `poetry run pytest` if `pyproject.toml` has `[tool.poetry]`. Use `uv run pytest` if `uv.lock` exists.

## Go

| Check | Framework | Run command |
|-------|-----------|-------------|
| `go.mod` exists | built-in | `go test ./...` |

## Rust

| Check | Framework | Run command |
|-------|-----------|-------------|
| `Cargo.toml` exists | built-in | `cargo test` |

## Ruby

| Check | Framework | Run command |
|-------|-----------|-------------|
| `spec/` dir + `Gemfile` has `rspec` | RSpec | `bundle exec rspec` |
| `test/` dir + `Gemfile` has `minitest` | minitest | `bundle exec rake test` |
| Rails project with `test/` | minitest | `bin/rails test` |
| Rails project with `spec/` | RSpec | `bin/rails spec` |

## Java / Kotlin

| Check | Framework | Run command |
|-------|-----------|-------------|
| `pom.xml` exists | JUnit (via Maven) | `mvn test` |
| `build.gradle` or `build.gradle.kts` | JUnit (via Gradle) | `./gradlew test` |

## Elixir

| Check | Framework | Run command |
|-------|-----------|-------------|
| `mix.exs` exists | ExUnit | `mix test` |

## PHP

| Check | Framework | Run command |
|-------|-----------|-------------|
| `phpunit.xml` or `phpunit.xml.dist` | PHPUnit | `vendor/bin/phpunit` |
| `composer.json` has `phpunit/phpunit` | PHPUnit | `vendor/bin/phpunit` |

## No framework found

If none of the above match, the repo has no test framework. Route to step 4 (test framework bootstrap).
