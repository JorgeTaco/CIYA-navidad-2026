begin;

update ciya.event set gold_test_reset_enabled = true
where singleton and not gold_test_reset_enabled;

commit;
