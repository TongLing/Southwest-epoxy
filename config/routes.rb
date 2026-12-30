Rails.application.routes.draw do
  root "welcome#index"
  get "up" => "rails/health#show", as: :rails_health_check

  get "create", to: "orders#new", as: :create_order
  get "search", to: "orders#search", as: :search_orders
  resources :orders, param: :order_number, only: %i[index show edit update], constraints: { order_number: %r{[^/]+} }

  namespace :api do
    order_number_constraint = { order_number: %r{[^/]+} }

    get "next-order-number", to: "orders#next_number"
    get "orders/:order_number/photo", to: "orders#photo", as: :order_photo, constraints: order_number_constraint
    post "orders/:order_number/registrations", to: "orders#register", constraints: order_number_constraint
    resources :orders, param: :order_number, only: %i[index show create destroy], constraints: order_number_constraint
  end
end
