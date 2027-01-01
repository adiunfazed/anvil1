Pod::Spec.new do |s|
  s.name = 'AnvilCapacitorPedometer'
  s.version = '1.0.0'
  s.summary = 'Native iOS pedometer bridge for ANVIL'
  s.license = { :type => 'UNLICENSED' }
  s.author = 'ANVIL'
  s.homepage = 'https://anvilapp.in'
  s.source = { :git => 'https://github.com/adiunfazed/anvil1.git', :tag => s.version.to_s }
  s.source_files = 'ios/**/*.{swift,h,m,c,cc,mm,cpp}'
  s.ios.deployment_target = '16.0'
  s.dependency 'Capacitor'
  s.swift_version = '5.9'
end
