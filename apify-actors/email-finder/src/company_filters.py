"""Strict company-name gate: rejects job-title / role-shaped headlines."""

import re


COMPANY_SUFFIXES: frozenset = frozenset({
    'ventures', 'capital', 'partners', 'fund', 'funds', 'group', 'labs',
    'technologies', 'tech', 'solutions', 'holdings', 'management', 'advisors',
    'associates', 'investments', 'studio', 'studios', 'inc', 'llc', 'ltd',
    'corp', 'gmbh', 'sa', 'bv', 'limited', 'incorporated', 'company',
    'industries', 'systems', 'networks', 'enterprises', 'foundation',
    'collective', 'consortium', 'federation',
})

NON_COMPANY_WORDS: frozenset = frozenset({
    # Degrees
    'mba', 'phd', 'jd', 'md', 'cfa', 'cpa', 'msc', 'bsc', 'ba', 'bs',
    'bba', 'dba', 'mfa', 'llm', 'pmp',
    # VC / investor generic
    'angel', 'investor', 'investors', 'investing', 'investment', 'advisor',
    'adviser', 'mentor', 'lp', 'gp', 'vc', 'backer', 'supporter', 'scout',
    # Schools / academia
    'harvard', 'stanford', 'wharton', 'insead', 'hbs', 'mit', 'yale',
    'princeton', 'columbia', 'oxford', 'cambridge', 'faculty', 'professor',
    'lecturer', 'instructor', 'student', 'alumni', 'alumnus', 'researcher',
    # Roles
    'operator', 'operating', 'consultant', 'consulting', 'founder',
    'cofounder', 'ceo', 'cto', 'coo', 'cmo', 'cfo', 'chro', 'cro', 'cpo',
    'director', 'executive', 'manager', 'owner', 'entrepreneur', 'strategist',
    'specialist', 'speaker', 'author', 'writer', 'coach', 'trainer',
    'freelance', 'independent', 'self', 'employed', 'fractional', 'interim',
    'retired', 'formerly', 'former', 'ex', 'previously',
    # Activity verbs
    'building', 'helping', 'scaling', 'growing', 'leading', 'mentoring',
    'advising', 'coaching', 'teaching',
    # Generic
    'professional', 'expert', 'guru', 'ninja', 'rockstar', 'veteran',
    'seasoned', 'passionate', 'driven', 'experienced',
    # Personal
    'dad', 'mom', 'father', 'mother', 'husband', 'wife', 'parent', 'family',
    'christian', 'catholic', 'jewish', 'muslim', 'hindu', 'buddhist',
    # Location
    'based', 'located', 'remote', 'global', 'international', 'worldwide',
})


# Words that, if they appear ANYWHERE as a separate token, disqualify the
# string as a company name even if the rest looks plausible. Catches
# job-title-shaped strings like "Faculty, UC Berkeley Haas" or
# "Investor Relations Manager".
DISQUALIFYING_ROLE_WORDS: frozenset = frozenset({
    'investor', 'investors', 'investing', 'investment',
    'faculty', 'professor', 'lecturer', 'instructor', 'student',
    'researcher', 'alumni', 'alumnus',
    'entrepreneur', 'founder', 'cofounder',
    'ceo', 'cto', 'coo', 'cmo', 'cfo',
    'consultant', 'consulting', 'advisor', 'adviser', 'mentor',
    'freelance', 'independent', 'retired', 'formerly', 'former',
    'mba', 'phd',
})


def is_confident_company(company: str) -> bool:
    if not company or len(company.strip()) < 3:
        return False
    lower = company.lower().strip()
    words = re.findall(r'[a-z]+', lower)
    if not words:
        return False
    if any(w in DISQUALIFYING_ROLE_WORDS for w in words):
        return False
    if any(w in COMPANY_SUFFIXES for w in words):
        return True
    if all(w in NON_COMPANY_WORDS for w in words):
        return False
    meaningful = [w for w in words if w not in NON_COMPANY_WORDS and len(w) >= 3]
    if not meaningful:
        return False
    if len(''.join(meaningful)) < 4:
        return False
    ratio = sum(1 for w in words if w in NON_COMPANY_WORDS) / len(words)
    if ratio > 0.6:
        return False
    return True
