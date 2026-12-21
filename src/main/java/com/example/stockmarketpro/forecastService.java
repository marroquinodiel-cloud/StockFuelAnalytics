package com.example.stockmarketpro;

import java.time.LocalDate;
import java.util.*;

public final class forecastService {
    private forecastService() {}
    public record Observation(String date, double price) {}
    public record Prediction(String date, double predictedPrice){}
    public static Map<String, Object> forecast(List<Observation>observations, int horizon){
        if(horizon < 1 || horizon >10) throw new IllegalArgumentException("Horizon must be 1-10 weeks");
        if(observations.size()<30) throw new IllegalArgumentException("At least 30 observations are required");
        for(Observation o : observations) if(!Double.isFinite(o.price()) || o.price() <= 0)
            throw new IllegalArgumentException("Invalid fuel price");
        int n = Math.min(30, observations.size());
        List<Observation> recent = observations.subList(observations.size()-n, observations.size());
        int split = (int)Math.floor(n*.8);
        double[] train = recent.subList(0,split).stream().mapToDouble(Observation::price).toArray();
        double[] validation = recent.subList(split, n).stream().mapToDouble(Observation::price).toArray();
        double[] initialFit = fit(train);
        double mae = 0, naiveMae = 0;
        for(int i=0; i<validation.length; i++){
            mae += Math.abs(validation[i] - predict(initialFit, split+i));
            // Same fixed forecast origin as the regression model.
            naiveMae += Math.abs(validation[i] - train[train.length - 1]);
        }
        mae /= validation.length;
        naiveMae /= validation.length;
        double[] all = recent.stream().mapToDouble(Observation::price).toArray();
        double[] model = fit(all);
        LocalDate date = LocalDate.parse(recent.get(n-1).date());
        List<Prediction> future = new ArrayList<>();
        for(int i=1; i<=horizon; i++)
        {
            date = date.plusWeeks(1);
                future.add(new Prediction(date.toString(), Math.max(0, predict(model, n - 1 + i))));
            }
            Map<String,Object> out = new LinkedHashMap<>();
            out.put("model", "Ordinary least squares linear trend (30 latest weeks)");
            out.put("asOf", recent.get(n-1).date());
            out.put("lastPrice", recent.get(n-1).price());
            out.put("horizon", horizon);
            out.put("predictions", future);
            out.put("validationMAE", mae);
            out.put("naiveValidationMAE", naiveMae);
            out.put("method", "80% chronological training, 20% holdout; final model refitted on latest 30 weeks; baseline holds the last training price constant");
            out.put("warning", "Experimental educational estimate in USD per gallon. "
                    + "Future dates are weekly intervals, not confirmed publication dates. "
                    + "No confidence intervals; forecast accuracy is not guaranteed.");
            return out;
        }

        private static double[] fit(double[] y){
            double mx = (y.length-1)/2.0, my=Arrays.stream(y).average().orElse(0), num = 0, den = 0;
            for(int i =0; i<y.length;i++){num+=(i-mx)*(y[i]-my); den+=(i-mx)*(i-mx);}
            double slope = den==0?0:num/den;
            return new double[]{my-slope*mx,slope};
        }
        private static double predict(double[] fit, int x){return fit[0]+fit[1]*x;}
    }
