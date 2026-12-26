// 舊網址相容：beedoo.com.tw/?project=xxx 是不動產站以前的建案連結
(function(){ if(/[?&]project=/.test(location.search)) location.replace('/realty/'+location.search); })();
