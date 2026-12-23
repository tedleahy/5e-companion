# A spell a subclass can grant under at least one of its progression rules.
class SubclassSpell < ApplicationRecord
  belongs_to :subclass
  belongs_to :spell
end
