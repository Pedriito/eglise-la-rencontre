-- Migration 023 : poste « Cadreur » dans l'équipe Production, ouvert à plusieurs bénévoles.
--
-- Plusieurs cadreurs (caméras) travaillent en même temps sur un service : le poste doit donc
-- accepter plusieurs bénévoles simultanément, comme « Chorale » / « Choriste » (migration 012).
-- Idempotente : peut être rejouée sans effet de bord.

-- La colonne vient de la migration 012, mais n'est pas garantie appliquée sur toutes les bases.
ALTER TABLE positions
  ADD COLUMN IF NOT EXISTS allow_multiple boolean NOT NULL DEFAULT false;

-- Crée le poste dans chaque équipe « Production » (ou le met à jour s'il existe déjà).
INSERT INTO positions (team_id, name, allow_multiple)
SELECT id, 'Cadreur', true
FROM teams
WHERE name = 'Production'
ON CONFLICT (team_id, name) DO UPDATE SET allow_multiple = true;
