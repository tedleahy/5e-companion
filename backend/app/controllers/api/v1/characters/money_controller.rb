module Api
  module V1
    module Characters
      class MoneyController < WritesController
        KINDS = %w[gain spend].freeze
        COINS = %w[copper silver electrum gold platinum].freeze
        # The contract caps typed pad amounts at six digits.
        MAX_AMOUNT = 999_999

        def create
          kind = body_params[:kind]
          coin = body_params[:coin]
          amount = body_params[:amount]
          unless KINDS.include?(kind) && COINS.include?(coin) && amount.is_a?(Integer) && (1..MAX_AMOUNT).cover?(amount)
            refuse_malformed
          end

          column = "#{coin}_pieces"
          write_sheet do |character|
            balance = character[column]
            if kind == "spend"
              raise CharacterWrite::Invalid, "Only #{balance} #{coin} to spend." if amount > balance

              character[column] = balance - amount
            else
              total = balance + amount
              raise CharacterWrite::Invalid, "That's more #{coin} than this sheet can hold." if total > MAX_INTEGER

              character[column] = total
            end
          end
        end
      end
    end
  end
end
