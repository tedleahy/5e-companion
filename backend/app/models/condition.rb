# A condition's rules, such as Poisoned. Exhaustion is one condition, and a character's level of it is
# saved on their CharacterEffect.
class Condition < ApplicationRecord
  include CatalogRecord
end
