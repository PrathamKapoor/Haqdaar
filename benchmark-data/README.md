# Reconciliation benchmark

Version reconciliation-fixtures-v1 preserves the 16 authored cases from the first local prototype. R01–R16 identify fixed request, evidence and recipient-event inputs. An event already belongs to the request's recipient. Exact revisions and review status determine next action. The task is to label cases by supplied, ready, missing or clarify. The optional reviewer may abstain with ambiguous.

The inputs are a synthetic model of evidence bookkeeping. The regulatory context for the demonstration appears in policies.mjs. Real case determinations are outside this dataset. The category-only comparator chooses ready when any document type matches, otherwise missing. Neither baseline is a user study.

Run node benchmark.mjs to score the original authored labels. Run node benchmark.mjs --blind to regenerate fixtures-v1.json without labels or predictions. A reviewer receives only those inputs and the classification task. An independent result must use {"version":"reconciliation-fixtures-v1","labels":{"R01":"supplied"}} with case IDs and final labels. Save the accepted review separately, then run node benchmark.mjs --adjudicated path/to/review.json. The comparison reports authored, independently labeled, agreed and unresolved counts. Disagreements and abstentions remain unresolved until reviewed.

The last local authored run returned reconciliation 16/16 and comparator 6/16. There are 16 cases in the frozen manifest. No 24-case score is established.

## India release benchmark
Run node benchmark-india.mjs for rao-india-fixtures-v2. The twelve authored SBI and LIC scenarios scored 12/12 for reconciliation and 6/12 for the document-type checklist. Version 1 remains runnable at 16/16 and 6/16. Run node benchmark-india.mjs --blind to regenerate the input-only fixture. Both results are author-labeled.
