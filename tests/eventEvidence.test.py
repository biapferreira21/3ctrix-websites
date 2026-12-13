"""Regression tests for the read-only official evidence collector and review extractor."""
import copy
import importlib.util
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[1]
def module(name,file):
    spec=importlib.util.spec_from_file_location(name,ROOT/'scripts'/file)
    result=importlib.util.module_from_spec(spec);spec.loader.exec_module(result);return result
collector=module('collector','collect-event-evidence.py')
extractor=module('extractor','extract-event-evidence.py')

class EvidenceTests(unittest.TestCase):
    def setUp(self):
        self.event={'id':'one','name':'Example AI Engineering 2027','city':'London','country':'United Kingdom','countryCode':'GB','start':'2027-04-01','end':'2027-04-02','details':{}}
        self.schema={'@type':'Event','name':'Example AI Engineering 2027','startDate':'2027-04-01','endDate':'2027-04-02','location':{'@type':'Place','name':'Example Hall','address':{'streetAddress':'1 High Street','addressLocality':'London','addressCountry':'GB'}}}
        self.evidence={'status':200,'url':'https://example.com/2027','text':'Example AI Engineering 2027 at Example Hall, 1 High Street, London.','schemaEvents':[self.schema]}
    def test_past_or_different_event_is_never_an_edition_match(self):
        wrong=copy.deepcopy(self.schema);wrong['startDate']='2026-04-01'
        self.assertEqual(collector.matching_schemas(self.event,[wrong]),[])
        wrong=copy.deepcopy(self.schema);wrong['name']='A completely different festival'
        self.assertEqual(collector.matching_schemas(self.event,[wrong]),[])
    def test_conflicting_locality_is_review_work_not_a_forced_address(self):
        self.schema['location']['address']['addressLocality']='Manchester'
        fact=extractor.candidate(self.event,self.evidence,'2026-12-13')
        self.assertNotIn('venueAddress',fact['details'])
        self.assertEqual(fact['review']['city']['source'],'Manchester')
        self.assertNotIn('Manchester, London',str(fact))
    def test_existing_venue_conflict_is_never_silently_overwritten(self):
        self.event['details']={'venueName':'Previous Hall'}
        fact=extractor.candidate(self.event,self.evidence,'2026-12-13')
        self.assertNotIn('venueName',fact['details'])
        self.assertEqual(fact['conflicts']['venueName']['source'],'Example Hall')
    def test_placeholder_hours_and_organisations_are_not_speaker_or_time_facts(self):
        self.event['end']='2027-04-01'
        self.schema.update(startDate='2027-04-01T04:00:00Z',endDate='2027-04-01T04:00:00Z',performer=[{'@type':'Organization','name':'Publisher Ltd'},{'@type':'Person','name':'Jane Doe'}])
        fact=extractor.candidate(self.event,self.evidence,'2026-12-13')
        self.assertNotIn('startsAt',fact['details'])
        self.assertTrue(fact['review']['placeholderTimes'])
        self.assertEqual(fact['review']['speakers'],['Jane Doe'])
    def test_expired_and_restricted_offers_do_not_become_current_general_prices(self):
        self.schema['offers']=[{'price':1,'priceCurrency':'GBP','name':'Student pass'},{'price':9,'priceCurrency':'GBP','name':'Early bird','priceValidUntil':'2026-11-30'},{'price':99,'priceCurrency':'GBP','name':'General pass'}]
        fact=extractor.candidate(self.event,self.evidence,'2026-12-13')
        self.assertEqual([p['amount'] for p in fact['review']['prices']],[99])
        self.assertNotIn('priceFrom',fact['details'])
    def test_structured_facts_remain_candidates_and_no_source_objects_are_mutated(self):
        original=copy.deepcopy(self.event)
        fact=extractor.candidate(self.event,self.evidence,'2026-12-13')
        self.assertEqual(fact['details']['venueName'],'Example Hall')
        self.assertEqual(self.event,original)

if __name__=='__main__':unittest.main()
