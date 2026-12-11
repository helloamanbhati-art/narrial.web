# Spec: `reply-engine`

Shared requirements: [README.md](README.md). Depends on `instagram-connection`, `business-knowledge`, and `reply-policy`.

## Objective

Classify incoming comments, retrieve approved evidence, generate concise on-brand reply candidates, and return a validated decision without side effects.

## Contract

- Input: normalized comment, safe media context, policy version, retrieved fact candidates, and tone profile.
- Output: schema-validated `ReplyDecision` from the shared spec.
- Unsupported, ambiguous, high-risk, weakly grounded, or invalid outputs require review or no reply.
- Prompt/template/model versions and fact IDs are recorded; secrets and cross-tenant content are excluded.

## Testing

Golden intent set, grounding precision, hallucination/adversarial cases, multilingual detection, prompt injection, malformed model output, timeouts, cost/token caps.

## Success criteria

Zero automatic factual claims without approved citations in the launch evaluation set; structured failures degrade to review; no generated output causes an external side effect.

## Open questions

Model provider; evaluation corpus ownership and minimum precision target before enabling automation.
