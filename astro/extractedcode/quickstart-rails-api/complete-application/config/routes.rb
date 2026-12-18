Rails.application.routes.draw do
  get "read", to: "posts#read"
  post "write", to: "posts#write"
end
