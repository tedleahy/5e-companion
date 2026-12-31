Rails.application.routes.draw do
  # Define your application routes per the DSL in https://guides.rubyonrails.org/routing.html

  # Reveal health status on /up that returns 200 if the app boots with no exceptions, otherwise 500.
  # Can be used by load balancers and uptime monitors to verify that the app is live.
  get "up" => "rails/health#show", as: :rails_health_check

  namespace :api do
    namespace :v1 do
      resources :characters, only: %i[index show] do
        # Changes to a sheet, with the paths in contracts/character-sheet/README.md. Each names its verb,
        # because `resources` would accept PUT as well as PATCH.
        scope module: :characters do
          patch "notes", to: "notes#update"
          patch "resources/:resource_id", to: "resources#update", format: false,
            constraints: { resource_id: %r{[^/]+} }
          post "money", to: "money#create"
          post "hit_points", to: "hit_points#create"
          patch "status", to: "status#update"
          post "rest/preview", to: "rests#preview"
          post "rest", to: "rests#create"
        end
      end
    end
  end

  # Defines the root path route ("/")
  # root "posts#index"
end
