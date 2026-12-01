#!/usr/bin/env bash
set -euo pipefail
tag=v1.0.0-rc.1
pin="docs/preview/releases/$tag.json"
notes="docs/preview/releases/$tag.md"
kit_name=ApkStart-International-Windows-Tester-Preview
asset_name=ApkStart-International-1.0.0-rc.1-Windows-x64.zip
asset="$RUNNER_TEMP/$asset_name"
api="repos/$GH_REPO"
target=$(jq -er '.revision | select(test("^[0-9a-f]{40}$"))' docs/preview/windows-rc.json)
run=$(jq -er '.testerRun | select(test("^[0-9]+$"))' "$pin")
id=$(jq -er '.kitId | select(test("^[0-9]+$"))' "$pin")
sha=$(jq -er '.sha256 | select(test("^[0-9a-f]{64}$"))' "$pin")
test -s "$notes"
grep -Fq "$sha" "$notes"
grep -Fq "$target" "$notes"
gh api "$api/compare/$target...$GITHUB_SHA" | jq -e '.status == "ahead" or .status == "identical"' >/dev/null
gh api "$api/actions/runs/$run" > "$RUNNER_TEMP/tester-run.json"
tested=$(jq -er 'select(.conclusion == "success" and .head_branch == "feature/international-foundation" and .path == ".github/workflows/tester-preview.yml") | .head_sha' "$RUNNER_TEMP/tester-run.json")
gh api "$api/contents/docs/preview/windows-rc.json?ref=$tested" --jq .content | base64 -d | cmp - docs/preview/windows-rc.json
gh api "$api/actions/artifacts/$id" | jq -e --arg name "$kit_name" --arg sha "$sha" --arg run "$run" --arg tested "$tested" \
  'select(.expired == false and .name == $name and .digest == ("sha256:" + $sha) and (.workflow_run.id|tostring) == $run and .workflow_run.head_sha == $tested)' >/dev/null
gh api "$api/actions/artifacts/$id/zip" > "$asset"
printf '%s  %s\n' "$sha" "$asset" | sha256sum --check --strict
for member in windows-rc.json INSTALLER-NOTICES.txt TESTING.en.md TESTING.vi.md; do
  unzip -p "$asset" "$member" | cmp - "docs/preview/$member"
done

# Refuse to overwrite an existing tag, release or asset with different provenance.
tag_sha=$(gh api "$api/git/matching-refs/tags/$tag" | jq -r --arg ref "refs/tags/$tag" '.[] | select(.ref == $ref) | .object.sha')
[[ -z "$tag_sha" || "$tag_sha" == "$target" ]]
release_state() {
  gh api --paginate "$api/releases?per_page=100" | jq -es --arg tag "$tag" '
    add | map(select(.tag_name == $tag)) |
    if length == 0 then {}
    elif length == 1 then .[0] | {isDraft:.draft,isPrerelease:.prerelease,targetCommitish:.target_commitish,assets,url:.html_url}
    else error("Multiple releases for the same tag") end'
}
state="$RUNNER_TEMP/rc1-release.json"
release_state > "$state"
if ! jq -e 'has("isDraft")' "$state" >/dev/null; then
  gh release create "$tag" --draft --prerelease --latest=false --target "$target" \
    --title 'ApkStart International 1.0.0-rc.1 — Windows Developer Preview' --notes-file "$notes"
  release_state > "$state"
fi
jq -e --arg target "$target" '.isPrerelease and .targetCommitish == $target' "$state" >/dev/null
if ! jq -e --arg name "$asset_name" '.assets | any(.name == $name)' "$state" >/dev/null; then
  jq -e '.isDraft and (.assets | length == 0)' "$state" >/dev/null
  gh release upload "$tag" "$asset"
  release_state > "$state"
fi
check_asset() {
  jq -e --arg name "$asset_name" --arg digest "sha256:$sha" \
    '(.assets | length == 1) and any(.assets[]; .name == $name and .digest == $digest and .state == "uploaded")' "$state" >/dev/null
}
check_asset
if jq -e '.isDraft' "$state" >/dev/null; then
  gh release edit "$tag" --draft=false --prerelease --latest=false --notes-file "$notes"
fi
release_state > "$state"
check_asset
jq -e 'select(.isPrerelease and (.isDraft | not)) | .url' "$state"
test "$(gh api "$api/git/ref/tags/$tag" --jq .object.sha)" = "$target"
