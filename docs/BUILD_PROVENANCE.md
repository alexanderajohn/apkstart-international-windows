# Build provenance and release verification

GitHub Artifact Attestations provide cryptographically verifiable build provenance, not Windows Authenticode signatures, malware analysis or a SmartScreen bypass. See [GitHub documentation](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations).

## Public RC1

The existing v1.0.0-rc.1 release remains unsigned and unchanged. Do not claim a new build's attestation applies to the old public release, even if its version is the same. Compare the public download to its [published checksums](https://github.com/alexanderajohn/apkstart-international-windows/releases/download/v1.0.0-rc.1/SHA256SUMS.txt). A matching hash is not proof of publisher identity.

## Opt-in provenance preview

In Actions → CI → Run workflow, choose the main branch and enable `attest_preview`. Alternatively, an authorized maintainer may include `[attest-preview]` in a reviewed main-branch commit message to request this job. No pull-request, other-branch or routine push generates these attestations.

The existing Windows test matrix, packaged UI/Explorer tests and installer smoke must pass. The build job verifies the portable inventory, checks the tested Setup checksum, creates a revision-qualified ZIP from the tested portable tree and verifies its extracted contents. A separate GitHub-hosted job receives only the immutable artifact ID from the same run. It checks both hashes, requests GitHub build provenance, then verifies the exact Setup and Portable bytes using the GitHub CLI. The preview is available in the run's artifacts, not published to Releases automatically.

Names include the commit abbreviation and Preview; these bytes are distinct from previously published RC1. Check the Actions run and attestation outcome before distributing them.

## Verify the downloaded preview

Extract the workflow artifact to a new folder. Install the official [GitHub CLI](https://cli.github.com/) if needed. In PowerShell, substitute the exact downloaded filenames:

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath '.\<preview-Setup.exe>'
gh attestation verify '.\<preview-Setup.exe>' --repo alexanderajohn/apkstart-international-windows --signer-workflow alexanderajohn/apkstart-international-windows/.github/workflows/ci.yml
gh attestation verify '.\<preview-Portable.zip>' --repo alexanderajohn/apkstart-international-windows --signer-workflow alexanderajohn/apkstart-international-windows/.github/workflows/ci.yml
```

Compare hashes with the adjacent SHA256SUMS.txt, and inspect the returned source revision and workflow. `PE-METADATA.json` records observed product versions and Authenticode status, not approval for signing. Only exact attested bytes pass verification. Do not run a preview that fails verification. The setup is still unsigned unless a separately verified Authenticode signing process has been completed.

For a future signed release generate checksums and attestations **after** signing and final packaging, repeat validation, and publish new immutable versioned assets only after human review.
