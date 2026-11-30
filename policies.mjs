const rbi = 'https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=13140';
const sbi = 'https://sbi.bank.in/web/personal-banking/information-services/deceased-settlement';
const sbiForms = 'https://sbi.bank.in/documents/16012/22770835/18122025_Revised%2BDeceased%2BClaim%2BForms%2Bfor%2BDeposits%2Band%2BSafe%2BDeposit%2BLockers.pdf/719e7408-ed57-a359-2c33-ccb12ba6d362?t=1766040111244';
const ca = 'https://www.sco.ca.gov/Files-UPD/02fClaimFilingHeirInstructions.pdf';
const sbiSources = [
  {id:'rbi-e',title:'RBI commercial-bank directions',url:rbi,locator:'Section E, paragraphs 282–286',
    dateKind:'section applicability',date:'2026-04-01',
    detail:'Ordinary deposit account with recorded nomination. The bank verifies nominee identity and death, checks known court restraints and informs the nominee in writing about trustee status. Government savings schemes follow separate rules.'},
  {id:'rbi-annex-v',title:'RBI standardized form and evidence',url:rbi,locator:'Paragraph 286 and Annex V',
    detail:'Signed nominee form, death certificate and an officially valid document for the nominee’s identity and address.'},
  {id:'sbi-form',title:'SBI revised deceased claim forms',url:sbiForms,locator:'Annex I-A, page 1',
    detail:'SBI labels its applicable form Annex I-A for nomination or a joint account with a survivorship clause.'},
  {id:'sbi-procedure',title:'SBI deceased settlement guidance',url:sbi,locator:'Introduction and claims with nomination',
    dateKind:'bank procedure revised from',date:'2025-12-16',
    detail:'SBI describes its revised procedure and gives branch acknowledgment and official portal information.'}
];
const californiaSources = [
  {id:'ca-signature',title:'California deceased-owner heir instructions',url:ca,locator:'Page 1, item 1 and signature footnote',
    dateKind:'document revision',date:'2022-05-05',
    detail:'The claimant or appropriate authorized signatory signs the Claim Affirmation Form. Other documentation depends on authority and property details.'},
  {id:'ca-death',title:'California death certificate instructions',url:ca,locator:'Page 3, item 7',
    detail:'California asks for all pages of the certified final death certificate. Foreign-language certificates have additional translation requirements.'},
  {id:'ca-authority',title:'California proof of authority',url:ca,locator:'Pages 4–6, authority sections beginning at item 13',
    detail:'Use the official instructions for evidence that applies to the claimant’s authority. Verify estate type, ownership and relationship manually.'}
];

const current = {
  'sbi-nominee-2026-11-29.v1':{id:'sbi-nominee-2026-11-29.v1',source:sbi,review:'historical synthetic baseline',effectiveDate:null,ruleSources:[]},
  'sbi-nominee-2026-11-30.v3':{
    id:'sbi-nominee-2026-11-30.v3',source:sbi,effectiveDate:{date:'2026-04-01',kind:'RBI section E applicability'},reviewedOn:'2026-11-30',ruleSources:sbiSources,
    scope:'Registered nominee for an ordinary SBI deposit. Court restraints, unclear nomination, disputes and government savings schemes require manual review.',
    references:{death:['rbi-annex-v'],form:['rbi-annex-v','sbi-form'],authority:['rbi-e'],identity:['rbi-annex-v']}
  },
  'ca-heir-2026-11-30.v3':{
    id:'ca-heir-2026-11-30.v3',source:'https://sco.ca.gov/upd_claim_filinginstr_heirs.html',effectiveDate:null,reviewedOn:'2026-11-30',ruleSources:californiaSources,
    scope:'Heir claiming California unclaimed property of a deceased owner. Confirm signatory authority, estate process and required documents with the Controller.',
    references:{death:['ca-death'],affirmation:['ca-signature']}
  }
};

export const policies = {
  ...current,
  'sbi-nominee-2026-11-30.v2':{
    ...current['sbi-nominee-2026-11-30.v3'],id:'sbi-nominee-2026-11-30.v2',effectiveDate:'2026-04-01',reviewedOn:undefined
  },
  'ca-heir-2026-11-30.v2':{
    ...current['ca-heir-2026-11-30.v3'],id:'ca-heir-2026-11-30.v2',reviewedOn:undefined
  }
};

const licForms = 'https://www.licindia.in/en/web/guest/download-forms';
const licRequirements = 'https://www.licindia.in/en/web/guest/claims-settlement-requirements';
const licSources = [
  {id:'lic-intimation',title:'LIC regular life policy death claim',url:licForms,locator:'Online Forms, Death Claims introduction',
    detail:'The person entitled to the policy money should intimate the branch servicing the policy. LIC confirms entitlement independently from the bank.'},
  {id:'lic-form-choice',title:'LIC default Form 3783 and optional Form 3783A',url:licForms,locator:'Death Claims items 1–2',
    detail:'LIC lists Claim Form A 3783, with 3783A available if the policy has run at least three years from risk commencement.'},
  {id:'lic-form-3783a',title:'LIC official Form 3783A',url:'https://www.licindia.in/documents/d/guest/3783-a-',locator:'Form number and claimant details, page 1',
    detail:'Use the official form and confirm requirements with the servicing branch.'},
  {id:'lic-death',title:'LIC certified death-register extract',url:licForms,locator:'Death Claims item 3',
    detail:'This example supplies a fictitious certified extract from the death register for review. Document suitability does not establish receipt or acceptance.'},
  {id:'lic-policy-document',title:'LIC original policy document and assignments',url:licForms,locator:'Death Claims item 4',
    detail:'The original policy document and any deeds of assignment are separate requirements. The servicing branch may request additional documents according to policy status.'},
  {id:'lic-conditions',title:'LIC claim requirements and policy status',url:licRequirements,locator:'Death claims, time from risk or revival and core documents',
    detail:'Confirm policy status, time from risk or last revival, and assumptions that affect the branch requirements.'}
];

policies['lic-regular-death-2026-11-30.v1'] = {
  id:'lic-regular-death-2026-11-30.v1',source:licForms,effectiveDate:null,reviewedOn:'2026-11-30',
  scope:'Fictitious regular life policy in force, risk commenced 2 April 2020, death 19 November 2026, no revival or reinstatement. Form 3783A may be used in this scenario. Send real questions to the LIC servicing branch. SBI nomination does not establish LIC authority.',
  ruleSources:licSources,
  references:{death:['lic-death'],form:['lic-form-choice','lic-form-3783a','lic-conditions'],bond:['lic-policy-document'],authority:['lic-intimation','lic-conditions']}
};
