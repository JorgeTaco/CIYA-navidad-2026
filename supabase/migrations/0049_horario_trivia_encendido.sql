begin;

update ciya.qr_activities
set details = jsonb_set(details, '{remate}',
  to_jsonb('¡Aprobado! No te pierdas el acto central de 19:10 a 19:30 en el hall.'::text))
where id = 'trivia-laboratorios'
  and details->>'remate' = '¡Aprobado! No te pierdas el acto central de 18:25 a 18:55 en el hall.';

commit;
