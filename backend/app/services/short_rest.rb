# A short rest, which can spend hit dice to heal. `preview` and `take` work from the same numbers.
class ShortRest < Rest
  REFILLED_BY = %w[short_rest].freeze

  # @param character [Character] - The character who rests, without unsaved changes.
  # @param hit_dice [Array<Hash>] - HitDiceSpend rows with string keys, already checked for shape.
  # @raise [CharacterWrite::Invalid] - When this sheet can't spend those dice.
  def initialize(character, hit_dice)
    super(character)
    @dice_pools = @pools.select { |pool| pool[:kind] == "hit_dice" }
    @spent = Hash.new(0)
    @spends = hit_dice.map { |spend| spend_row(spend) }
    # Healing refuses unknown hit points, so it's worked out only when there's something to heal.
    @healed = HitPoints.new(character).healed(healing) if @spends.any?
  end

  # @return [Hash] - The contract's ShortRestPreview.
  def preview
    wakes = @character.current_hit_points == 0 && @healed&.positive?
    {
      length: "short",
      lock_version: @character.lock_version,
      changes: refills.map { |pool| refill_row(pool) } + hit_point_rows + hit_dice_rows,
      **endings("short_rest", *("hit_points_regained" if wakes)),
      needs: estimated? ? [ "hit_dice_rolls" ] : [],
      spending: { pools: @dice_pools.map { |pool| pool_row(pool) }, spends: @spends },
    }
  end

  # @param rows [CharacterWrite] - The write that saves it all.
  # @raise [CharacterWrite::Invalid] - When some dice haven't been rolled.
  def take(rows)
    raise CharacterWrite::Invalid, "Enter what the hit dice rolled first." if estimated?

    refills.each { |pool| set_uses(rows, pool, pool[:maximum]) }
    @spent.each { |pool, count| set_uses(rows, pool, pool[:current] - count) }
    HitPoints.new(@character, rows).heal(healing) if @spends.any?
    @expiry.end_effects(rows, @expiry.due_on("short_rest"))
  end

  private

  def healing = @spends.sum { |spend| spend[:healing] }

  def estimated? = @spends.any? { |spend| spend[:estimated] }

  # Checks one spend against its pool and works out what it heals, before the maximum caps it.
  def spend_row(spend)
    id, count = spend.values_at("resource_id", "count")
    pool = @dice_pools.find { |row| row[:id] == id }
    raise CharacterWrite::Invalid, "Those hit dice aren't on this sheet." unless pool

    die = die(pool)
    raise CharacterWrite::Invalid, "#{pool[:name]}: the size of the die isn't recorded." unless die

    # An earlier spend may have used some of the same pool.
    @spent[pool] += count
    raise CharacterWrite::Invalid, "#{pool[:name]}: #{pool[:current]} left to spend." if @spent[pool] > pool[:current]

    rolled = rolled(spend, count, die)
    modifier = count * constitution
    # The average of a die is half a point above half its sides. An odd number of dice rounds down.
    dice = rolled || (count * (die + 1)).div(2)
    { resource_id: id, count: count, modifier: modifier, healing: [ dice + modifier, 0 ].max, estimated: rolled.nil? }
  end

  # @return [Integer, nil] - The dice added up, or nil when none have been entered.
  def rolled(spend, count, die)
    faces, total = spend.values_at("faces", "total")
    if faces && !faces.all? { |face| face.between?(1, die) }
      raise CharacterWrite::Invalid, "A d#{die} rolls from 1 to #{die}."
    end
    if total && !total.between?(count, count * die)
      raise CharacterWrite::Invalid, "#{count}d#{die} rolls from #{count} to #{count * die}."
    end

    faces&.sum || total
  end

  def constitution = @sheet.abilities.modifier("con")

  def die(pool) = @sheet.resources.hit_die(@rows.fetch(pool[:id]))

  def pool_row(pool)
    { resource_id: pool[:id], name: pool[:name], die: die(pool), available: pool[:current], modifier: constitution }
  end

  def refill_row(pool)
    detail = REFILLS.fetch("short_rest")
    if pool[:kind] == "pact_magic" && pool[:slot_level]
      spent = pool[:maximum] - pool[:current]
      number = "#{SheetText.count_word(spent)} " if spent > 1
      detail = "The #{number}#{pool[:slot_level].ordinalize}-level #{"slot".pluralize(spent)} spent"
    end
    { kind: "resource", resource_id: pool[:id], name: pool[:name], detail: detail,
      before: pool[:current], after: pool[:maximum], }
  end

  # Shown even when none of it fits, so the player sees the dice would be wasted.
  def hit_point_rows
    return [] if @spends.empty?

    before = @character.current_hit_points
    fits = @healed - before
    detail = "#{healing} from the hit dice#{", and #{fits} fit" if fits < healing}"
    detail = "Whatever the hit dice roll" if estimated?
    [ { kind: "hit_points", resource_id: nil, name: "Hit points", detail: detail, before: before, after: @healed } ]
  end

  def hit_dice_rows
    @dice_pools.select { |pool| @spent.key?(pool) }.map do |pool|
      { kind: "hit_dice", resource_id: pool[:id], name: pool[:name], detail: "#{@spent[pool]} spent to heal",
        before: pool[:current], after: pool[:current] - @spent[pool], }
    end
  end
end
