# Run using bin/ci

CI.run do
  step "Setup", "env RAILS_ENV=test bin/setup --skip-server"

  step "Style: Ruby", "bin/rubocop"

  step "Security: Gem audit", "bin/bundler-audit"
  step "Security: Brakeman code analysis", "bin/brakeman --quiet --no-pager --exit-on-warn --exit-on-error"
  step "Tests: Seeds", "env RAILS_ENV=test bin/rails db:seed:replant"
  # Single-worker tests use this database, and fixtures only clear their own tables.
  # Clean up before tests even if seeding failed partway.
  step "Clean up test seeds", "env RAILS_ENV=test bin/rails db:truncate_all"
  step "Tests: Rails", "bin/rails test"

  # Optional: Run system tests
  # step "Tests: System", "bin/rails test:system"

  # Optional: set a green GitHub commit status to unblock PR merge.
  # Requires the `gh` CLI and `gh extension install basecamp/gh-signoff`.
  # if success?
  #   step "Signoff: All systems go. Ready for merge and deploy.", "gh signoff"
  # else
  #   failure "Signoff: CI failed. Do not merge or deploy.", "Fix the issues and try again."
  # end
end
